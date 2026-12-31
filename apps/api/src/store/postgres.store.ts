import { and, asc, eq, gt, lt, ne } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Logger } from "@nestjs/common";
import pg from "pg";
import type { AttemptEvent } from "@dunialab/mastery";
import * as schema from "../db/schema.js";
import { EmailTakenError, ProfileGoneError, type ChildProfile, type ParentSession, type Store } from "./store.js";

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";
/** Postgres's error code; drizzle wraps the driver's error. */
const codeOf = (err: unknown) => (err as { code?: string }).code ?? (err as { cause?: { code?: string } }).cause?.code;
/** "Last used" is written at most this often, so reading does not mean writing every time. */
const TOUCH_EVERY_MS = 60 * 60_000;

export class PostgresStore implements Store {
  readonly kind = "postgres" as const;
  private readonly log = new Logger("PostgresStore");
  private readonly pool: pg.Pool;
  private readonly db: NodePgDatabase<typeof schema>;

  constructor(databaseUrl: string) {
    this.pool = new pg.Pool({ connectionString: databaseUrl, max: 10, connectionTimeoutMillis: 5_000 });
    // Without a listener, a connection dropped while idle (a database restart) stops the whole API. The pool
    // replaces it by itself.
    this.pool.on("error", (err) => this.log.warn(`idle database connection lost: ${err.message}`));
    this.db = drizzle(this.pool, { schema });
  }

  async createParent(email: string, passwordHash: string) {
    try {
      const [row] = await this.db.insert(schema.parents).values({ email, passwordHash }).returning();
      return row!;
    } catch (err) {
      if (codeOf(err) === UNIQUE_VIOLATION) throw new EmailTakenError();
      throw err;
    }
  }

  async findParentByEmail(email: string) {
    const [row] = await this.db.select().from(schema.parents).where(eq(schema.parents.email, email)).limit(1);
    return row ?? null;
  }

  async findParentById(parentId: string) {
    const [row] = await this.db.select().from(schema.parents).where(eq(schema.parents.id, parentId)).limit(1);
    return row ?? null;
  }

  async createSession(parentId: string, passwordHash: string, now: Date): Promise<ParentSession | null> {
    return this.db.transaction(async (tx) => {
      // The row lock makes this wait for a password change in progress, and then see its result.
      const [parent] = await tx
        .select({ id: schema.parents.id })
        .from(schema.parents)
        .where(and(eq(schema.parents.id, parentId), eq(schema.parents.passwordHash, passwordHash)))
        .for("share");
      if (!parent) return null;
      const [row] = await tx.insert(schema.parentSessions).values({ parentId, createdAt: now, lastUsedAt: now }).returning();
      return row!;
    });
  }

  async useSession(sessionId: string, now: Date, idleMs: number): Promise<ParentSession | null> {
    const s = schema.parentSessions;
    const [row] = await this.db.select().from(s).where(eq(s.id, sessionId)).limit(1);
    if (!row) return null;
    const unusedFor = now.getTime() - row.lastUsedAt.getTime();
    if (unusedFor > idleMs) {
      await this.db.delete(s).where(and(eq(s.id, sessionId), lt(s.lastUsedAt, new Date(now.getTime() - idleMs))));
      return null;
    }
    if (unusedFor > TOUCH_EVERY_MS) await this.db.update(s).set({ lastUsedAt: now }).where(eq(s.id, sessionId));
    return row;
  }

  async endSession(sessionId: string) {
    await this.db.delete(schema.parentSessions).where(eq(schema.parentSessions.id, sessionId));
  }

  async endAllSessions(parentId: string) {
    const rows = await this.db.delete(schema.parentSessions).where(eq(schema.parentSessions.parentId, parentId)).returning({ id: schema.parentSessions.id });
    return rows.length;
  }

  async changePassword(parentId: string, currentHash: string, newHash: string, keepSessionId: string) {
    return this.db.transaction(async (tx) => {
      const changed = await tx
        .update(schema.parents)
        .set({ passwordHash: newHash })
        .where(and(eq(schema.parents.id, parentId), eq(schema.parents.passwordHash, currentHash)))
        .returning({ id: schema.parents.id });
      if (changed.length === 0) return false;
      await tx.delete(schema.parentSessions).where(and(eq(schema.parentSessions.parentId, parentId), ne(schema.parentSessions.id, keepSessionId)));
      await tx.delete(schema.passwordResets).where(eq(schema.passwordResets.parentId, parentId));
      return true;
    });
  }

  async createPasswordReset(parentId: string, tokenHash: string, expiresAt: Date) {
    await this.db
      .insert(schema.passwordResets)
      .values({ parentId, tokenHash, expiresAt })
      .onConflictDoUpdate({ target: schema.passwordResets.parentId, set: { tokenHash, expiresAt } });
  }

  async usePasswordReset(tokenHash: string, newHash: string, now: Date) {
    return this.db.transaction(async (tx) => {
      // Deleting it is what uses it up: of two requests with the same link, only one gets the row.
      const [reset] = await tx
        .delete(schema.passwordResets)
        .where(and(eq(schema.passwordResets.tokenHash, tokenHash), gt(schema.passwordResets.expiresAt, now)))
        .returning();
      if (!reset) return null;
      const [parent] = await tx.update(schema.parents).set({ passwordHash: newHash }).where(eq(schema.parents.id, reset.parentId)).returning();
      await tx.delete(schema.parentSessions).where(eq(schema.parentSessions.parentId, reset.parentId));
      return parent ?? null;
    });
  }

  async addConsent(parentId: string, policyVersion: string, method: string) {
    const [row] = await this.db.insert(schema.consents).values({ parentId, policyVersion, method }).returning();
    return row!;
  }

  async hasConsent(parentId: string, policyVersion: string) {
    const rows = await this.db
      .select({ id: schema.consents.id })
      .from(schema.consents)
      .where(and(eq(schema.consents.parentId, parentId), eq(schema.consents.policyVersion, policyVersion)))
      .limit(1);
    return rows.length > 0;
  }

  async consentGivenAt(parentId: string, policyVersion: string) {
    const [row] = await this.db
      .select({ givenAt: schema.consents.givenAt })
      .from(schema.consents)
      .where(and(eq(schema.consents.parentId, parentId), eq(schema.consents.policyVersion, policyVersion)))
      .orderBy(asc(schema.consents.givenAt))
      .limit(1);
    return row?.givenAt ?? null;
  }

  async setPictures(parentId: string, profileId: string, pinHash: string) {
    const p = schema.childProfiles;
    const rows = await this.db.update(p).set({ pinHash }).where(and(eq(p.id, profileId), eq(p.parentId, parentId))).returning({ id: p.id });
    return rows.length > 0;
  }

  async deleteProfile(parentId: string, profileId: string) {
    const p = schema.childProfiles;
    const rows = await this.db.delete(p).where(and(eq(p.id, profileId), eq(p.parentId, parentId))).returning({ id: p.id });
    return rows.length > 0; // its answers go with it (cascade)
  }

  async deleteParent(parentId: string) {
    await this.db.delete(schema.parents).where(eq(schema.parents.id, parentId));
  }

  async createProfile(parentId: string, p: { nickname: string; grade: number; pinHash: string }) {
    const [row] = await this.db.insert(schema.childProfiles).values({ parentId, ...p }).returning();
    return row!;
  }

  async listProfiles(parentId: string): Promise<ChildProfile[]> {
    return this.db.select().from(schema.childProfiles).where(eq(schema.childProfiles.parentId, parentId));
  }

  async getProfile(parentId: string, profileId: string) {
    const [row] = await this.db
      .select()
      .from(schema.childProfiles)
      .where(and(eq(schema.childProfiles.id, profileId), eq(schema.childProfiles.parentId, parentId)))
      .limit(1);
    return row ?? null;
  }

  async insertEvents(packId: string, events: AttemptEvent[]) {
    if (events.length === 0) return 0;
    const rows = await this.db
      .insert(schema.learningEvents)
      .values(
        events.map((e) => ({
          eventId: e.eventId,
          profileId: e.profileId,
          packId,
          skillId: e.skillId,
          taskId: e.taskId,
          kind: e.kind,
          correct: e.correct,
          occurredAt: new Date(e.occurredAt),
          context: e.context,
          checkedBy: e.checkedBy ?? null,
        })),
      )
      .onConflictDoNothing({ target: schema.learningEvents.eventId })
      .returning({ id: schema.learningEvents.eventId })
      .catch((err: unknown) => {
        throw codeOf(err) === FOREIGN_KEY_VIOLATION ? new ProfileGoneError() : err;
      });
    return rows.length;
  }

  async listEvents(profileId: string, packId: string): Promise<AttemptEvent[]> {
    const rows = await this.db
      .select()
      .from(schema.learningEvents)
      .where(and(eq(schema.learningEvents.profileId, profileId), eq(schema.learningEvents.packId, packId)));
    return rows.map((r) => ({
      eventId: r.eventId,
      profileId: r.profileId,
      skillId: r.skillId,
      taskId: r.taskId,
      kind: r.kind as AttemptEvent["kind"],
      correct: r.correct,
      occurredAt: r.occurredAt.toISOString(),
      context: r.context as AttemptEvent["context"],
      ...(r.checkedBy ? { checkedBy: r.checkedBy as "ai" | "local" } : {}),
    }));
  }

  async close() {
    await this.pool.end();
  }
}
