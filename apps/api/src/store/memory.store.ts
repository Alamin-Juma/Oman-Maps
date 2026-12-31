import { randomUUID } from "node:crypto";
import type { AttemptEvent } from "@dunialab/mastery";
import { EmailTakenError, ProfileGoneError, type ChildProfile, type Consent, type Parent, type ParentSession, type Store } from "./store.js";

/** In-memory adapter for tests and local demos. Not for production. */
export class InMemoryStore implements Store {
  readonly kind = "memory" as const;
  private parents = new Map<string, Parent>();
  private consents: Consent[] = [];
  private profiles = new Map<string, ChildProfile>();
  private events = new Map<string, AttemptEvent & { packId: string }>();

  private sessions = new Map<string, ParentSession & { lastUsedAt: Date }>();
  private resets = new Map<string, { parentId: string; expiresAt: Date }>();

  async createParent(email: string, passwordHash: string): Promise<Parent> {
    if (await this.findParentByEmail(email)) throw new EmailTakenError();
    const p: Parent = { id: randomUUID(), email, passwordHash, createdAt: new Date() };
    this.parents.set(p.id, p);
    return p;
  }

  async findParentByEmail(email: string) {
    return [...this.parents.values()].find((p) => p.email === email) ?? null;
  }

  async findParentById(parentId: string) {
    return this.parents.get(parentId) ?? null;
  }

  async createSession(parentId: string, passwordHash: string, now: Date): Promise<ParentSession | null> {
    if (this.parents.get(parentId)?.passwordHash !== passwordHash) return null;
    const s = { id: randomUUID(), parentId, lastUsedAt: now };
    this.sessions.set(s.id, s);
    return s;
  }

  async useSession(sessionId: string, now: Date, idleMs: number): Promise<ParentSession | null> {
    const s = this.sessions.get(sessionId);
    if (!s || now.getTime() - s.lastUsedAt.getTime() > idleMs) return null;
    s.lastUsedAt = now;
    return s;
  }

  async endSession(sessionId: string) {
    this.sessions.delete(sessionId);
  }

  async endAllSessions(parentId: string) {
    return this.endSessionsExcept(parentId, null);
  }

  private endSessionsExcept(parentId: string, keep: string | null): number {
    const ended = [...this.sessions.values()].filter((s) => s.parentId === parentId && s.id !== keep);
    for (const s of ended) this.sessions.delete(s.id);
    return ended.length;
  }

  private cancelResets(parentId: string) {
    for (const [hash, r] of this.resets) if (r.parentId === parentId) this.resets.delete(hash);
  }

  async changePassword(parentId: string, currentHash: string, newHash: string, keepSessionId: string) {
    const parent = this.parents.get(parentId);
    if (parent?.passwordHash !== currentHash) return false;
    this.parents.set(parentId, { ...parent, passwordHash: newHash });
    this.endSessionsExcept(parentId, keepSessionId);
    this.cancelResets(parentId);
    return true;
  }

  async createPasswordReset(parentId: string, tokenHash: string, expiresAt: Date) {
    this.cancelResets(parentId);
    this.resets.set(tokenHash, { parentId, expiresAt });
  }

  async usePasswordReset(tokenHash: string, newHash: string, now: Date) {
    const reset = this.resets.get(tokenHash);
    const parent = reset && reset.expiresAt > now ? this.parents.get(reset.parentId) : undefined;
    if (!parent) return null;
    const updated = { ...parent, passwordHash: newHash };
    this.parents.set(parent.id, updated);
    this.endSessionsExcept(parent.id, null);
    this.cancelResets(parent.id);
    return updated;
  }

  async addConsent(parentId: string, policyVersion: string, method: string): Promise<Consent> {
    const c: Consent = { id: randomUUID(), parentId, policyVersion, method, givenAt: new Date() };
    this.consents.push(c);
    return c;
  }

  async hasConsent(parentId: string, policyVersion: string) {
    return this.consents.some((c) => c.parentId === parentId && c.policyVersion === policyVersion);
  }

  async consentGivenAt(parentId: string, policyVersion: string) {
    return this.consents.find((c) => c.parentId === parentId && c.policyVersion === policyVersion)?.givenAt ?? null;
  }

  async setPictures(parentId: string, profileId: string, pinHash: string) {
    const p = await this.getProfile(parentId, profileId);
    if (p) this.profiles.set(profileId, { ...p, pinHash });
    return p !== null;
  }

  async deleteProfile(parentId: string, profileId: string) {
    if (!(await this.getProfile(parentId, profileId))) return false;
    this.profiles.delete(profileId);
    for (const [id, e] of this.events) if (e.profileId === profileId) this.events.delete(id);
    return true;
  }

  async deleteParent(parentId: string) {
    for (const p of await this.listProfiles(parentId)) await this.deleteProfile(parentId, p.id);
    this.consents = this.consents.filter((c) => c.parentId !== parentId);
    this.endSessionsExcept(parentId, null);
    this.cancelResets(parentId);
    this.parents.delete(parentId);
  }

  async createProfile(parentId: string, p: { nickname: string; grade: number; pinHash: string }) {
    const profile: ChildProfile = { id: randomUUID(), parentId, ...p, createdAt: new Date() };
    this.profiles.set(profile.id, profile);
    return profile;
  }

  async listProfiles(parentId: string) {
    return [...this.profiles.values()].filter((p) => p.parentId === parentId);
  }

  async getProfile(parentId: string, profileId: string) {
    const p = this.profiles.get(profileId);
    return p && p.parentId === parentId ? p : null;
  }

  async insertEvents(packId: string, events: AttemptEvent[]) {
    let inserted = 0;
    if (events.some((e) => !this.profiles.has(e.profileId))) throw new ProfileGoneError();
    for (const e of events) {
      if (this.events.has(e.eventId)) continue;
      this.events.set(e.eventId, { ...e, packId });
      inserted++;
    }
    return inserted;
  }

  async listEvents(profileId: string, packId: string) {
    return [...this.events.values()]
      .filter((e) => e.profileId === profileId && e.packId === packId)
      .map(({ packId: _p, ...e }) => e);
  }

  async close() {}
}
