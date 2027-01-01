/**
 * Teacher classes (docs/briefs/teacher-classes.md, ADR-0014).
 *
 *  - A teacher makes a class and a code. Only a parent can put a child in it, with their password.
 *  - The teacher sees a nickname and a status per skill. The place in the class IS the permission: when it goes, so does the sight.
 */
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Inject, Injectable, Logger, NotFoundException, Param, Post, PreconditionFailedException, Query, Res, UseGuards, type CanActivate } from "@nestjs/common";
import { z } from "zod";
import type { Locale, WarmUp } from "@dunialab/content";
import { localDay } from "@dunialab/mastery";
import type { AttemptLimiter } from "../auth/attempt-limiter.js";
import { Parent, ParentAuthGuard, type AuthedParent } from "../auth/auth.guard.js";
import { PasswordConfirmation, refuseIfLimited, type HeaderSink } from "../auth/confirm-password.js";
import { parse } from "../common/zod.js";
import type { AppConfig } from "../config.js";
import type { ContentRegistry } from "../content/content-registry.js";
import type { SchoolClass, Store } from "../store/store.js";
import { ATTEMPT_LIMITER, CLOCK, CONFIG, CONTENT, STORE } from "../tokens.js";
import { endOfYear, newClassCode, readClassCode } from "./class-code.js";
import { classTable } from "./class-table.js";
import { goingWell, teachAgain } from "./teach-again.js";

const CODE_LASTS_MS = 14 * 24 * 60 * 60_000;
const MAX_CLASSES = 10;
const MAX_CHILDREN = 120;

const ClassBody = z.object({ schoolName: z.string().trim().min(1).max(80), className: z.string().trim().min(1).max(40), grade: z.number().int().min(1).max(12) }).strict();
const PasswordBody = z.object({ password: z.string().min(1).max(200) }).strict();
const CodeBody = z.object({ code: z.string().max(40) }).strict();
const JoinBody = z.object({ code: z.string().max(40), profileId: z.string().uuid(), password: z.string().min(1).max(200) }).strict();
const TableQuery = z.object({ packId: z.string().min(1), locale: z.enum(["en", "sw"]).default("en") });

/** An id that cannot be one is "not found", like someone else's. */
function idOr404(id: string): string {
  if (!z.string().uuid().safeParse(id).success) throw new NotFoundException();
  return id;
}

@Injectable()
export class ClassesEnabledGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}
  canActivate() {
    if (!this.config.classesEnabled) throw new ForbiddenException("classes are not switched on here");
    return true;
  }
}

/** The teacher's side. */
@Controller("v1/classes")
@UseGuards(ParentAuthGuard)
export class ClassesController {
  private readonly log = new Logger("Classes");

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(CONTENT) private readonly content: ContentRegistry,
    @Inject(CLOCK) private readonly now: () => number,
    @Inject(PasswordConfirmation) private readonly passwords: PasswordConfirmation,
  ) {}

  private view(c: SchoolClass & { children: number }) {
    const live = c.code !== null && c.codeExpiresAt !== null && c.codeExpiresAt.getTime() > this.now();
    return {
      id: c.id,
      schoolName: c.schoolName,
      className: c.className,
      grade: c.grade,
      code: live ? c.code : null,
      codeExpiresAt: live ? c.codeExpiresAt!.toISOString() : null,
      endsAt: c.endsAt.toISOString(),
      children: c.children,
    };
  }

  private async own(teacherId: string, classId: string) {
    await this.store.dropEndedClasses(new Date(this.now()));
    const found = await this.store.getClass(teacherId, idOr404(classId));
    if (!found) throw new NotFoundException();
    return found;
  }

  private freshCode() {
    return { code: newClassCode(), codeExpiresAt: new Date(this.now() + CODE_LASTS_MS) };
  }

  /** The one call that works when classes are switched off: the app asks it whether to offer them. */
  @Get()
  async list(@Parent() { parentId }: AuthedParent) {
    if (!this.config.classesEnabled) return { available: false, classes: [] };
    await this.store.dropEndedClasses(new Date(this.now()));
    return { available: true, classes: (await this.store.listClasses(parentId)).map((c) => this.view(c)) };
  }

  @Post()
  @UseGuards(ClassesEnabledGuard)
  async create(@Parent() { parentId }: AuthedParent, @Body() body: unknown) {
    const input = parse(ClassBody, body);
    const now = this.now();
    await this.store.dropEndedClasses(new Date(now));
    const made = await this.store.createClass({ teacherId: parentId, ...input, ...this.freshCode(), endsAt: endOfYear(now, this.config.utcOffsetMinutes), createdAt: new Date(now) }, MAX_CLASSES);
    if (!made) throw new ConflictException(`an account can have ${MAX_CLASSES} classes`);
    return this.view({ ...made, children: 0 });
  }

  @Post(":id/code")
  @HttpCode(200)
  @UseGuards(ClassesEnabledGuard)
  async newCode(@Parent() { parentId }: AuthedParent, @Param("id") id: string) {
    return this.setCode(parentId, id, this.freshCode());
  }

  @Post(":id/code/stop")
  @HttpCode(200)
  @UseGuards(ClassesEnabledGuard)
  async stopCode(@Parent() { parentId }: AuthedParent, @Param("id") id: string) {
    return this.setCode(parentId, id, { code: null, codeExpiresAt: null });
  }

  private async setCode(teacherId: string, id: string, next: { code: string | null; codeExpiresAt: Date | null }) {
    const c = await this.own(teacherId, id);
    if (!(await this.store.setClassCode(teacherId, c.id, next.code, next.codeExpiresAt))) throw new NotFoundException();
    return this.view({ ...c, ...next });
  }

  @Get(":id/table")
  @UseGuards(ClassesEnabledGuard)
  async table(@Parent() { parentId }: AuthedParent, @Param("id") id: string, @Query() query: unknown) {
    const q = parse(TableQuery, query);
    const c = await this.own(parentId, id);
    const loaded = this.content.get(q.packId);
    if (!loaded) throw new BadRequestException(`unknown content pack "${q.packId}"`);
    const { utcOffsetMinutes } = this.config;
    const members = await this.store.listMembers(c.id, q.packId);
    const skills = loaded.pack.skills.map((s) => ({ id: s.id, label: s.parentLabel[q.locale] }));
    const table = classTable(members, skills, { utcOffsetMinutes, today: localDay(new Date(this.now()).toISOString(), utcOffsetMinutes) });
    const again = teachAgain(members.map((m) => m.events), loaded.pack.warmUps ?? []);
    return {
      class: this.view({ ...c, children: members.length }),
      ...table,
      goingWell: goingWell(table.skills, members.length),
      teachAgain: again?.kind === "warm-up" ? { kind: again.kind, share: again.share, ...this.warmUpText(again.warmUp, skills, q.locale) } : again,
    };
  }

  /** Only what the teacher reads: no question or pack ids. */
  private warmUpText(w: WarmUp, skills: readonly { id: string; label: string }[], locale: Locale) {
    return { skill: skills.find((s) => s.id === w.skillId)!.label, mixUp: w.mixUp[locale], minutes: w.minutes, steps: w.steps.map((s) => s[locale]), listenFor: w.listenFor[locale] };
  }

  @Post(":id/members/:memberId/remove")
  @HttpCode(200)
  @UseGuards(ClassesEnabledGuard)
  async removeMember(@Parent() { parentId }: AuthedParent, @Param("id") id: string, @Param("memberId") memberId: string) {
    if (!(await this.store.removeMember(parentId, idOr404(id), idOr404(memberId)))) throw new NotFoundException();
    this.log.log(`deleted on request: class place ${memberId}`);
    return { removed: true };
  }

  /** The class and every place in it. No child loses any progress. */
  @Post(":id/close")
  @HttpCode(200)
  @UseGuards(ClassesEnabledGuard)
  async close(@Parent() { parentId }: AuthedParent, @Param("id") id: string, @Body() body: unknown, @Res({ passthrough: true }) res: HeaderSink) {
    const { password } = parse(PasswordBody, body);
    const c = await this.own(parentId, id);
    await this.passwords.require(parentId, password, res);
    if (!(await this.store.deleteClass(parentId, c.id))) throw new NotFoundException();
    // Ids only, so a restored backup can be cleaned again (docs/engineering/runbook.md).
    this.log.log(`deleted on request: class ${c.id}`);
    return { closed: true };
  }
}

/** The parent's side: look at a class, join it, see where a child is shown, and stop. */
@Controller("v1")
@UseGuards(ParentAuthGuard, ClassesEnabledGuard)
export class ClassPlacesController {
  private readonly log = new Logger("Classes");

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(ATTEMPT_LIMITER) private readonly limiter: AttemptLimiter,
    @Inject(CLOCK) private readonly now: () => number,
    @Inject(PasswordConfirmation) private readonly passwords: PasswordConfirmation,
  ) {}

  /** Unknown, old, stopped, replaced: one answer for all of them. */
  private async classFor(parentId: string, typed: string, res: HeaderSink): Promise<SchoolClass> {
    const limit = this.config.rateLimits.classCodeTriesPerParent;
    const key = `class-code:${parentId}`;
    refuseIfLimited(this.limiter, res, [[key, limit]]);
    // Counted before the look-up, and right codes too: a known good code must not reset the count.
    this.limiter.record(key, limit);
    const now = new Date(this.now());
    await this.store.dropEndedClasses(now);
    const code = readClassCode(typed);
    const found = code ? await this.store.findClassByCode(code, now) : null;
    if (!found) throw new NotFoundException("this code does not work");
    return found;
  }

  @Post("class-codes/look")
  @HttpCode(200)
  async look(@Parent() { parentId }: AuthedParent, @Body() body: unknown, @Res({ passthrough: true }) res: HeaderSink) {
    const { schoolName, className, grade } = await this.classFor(parentId, parse(CodeBody, body).code, res);
    return { schoolName, className, grade };
  }

  @Post("class-codes/join")
  @HttpCode(200)
  async join(@Parent() { parentId }: AuthedParent, @Body() body: unknown, @Res({ passthrough: true }) res: HeaderSink) {
    const { code, profileId, password } = parse(JoinBody, body);
    const found = await this.classFor(parentId, code, res);
    if (!(await this.store.getProfile(parentId, profileId))) throw new NotFoundException("this child is not on the account");
    if (!(await this.store.hasConsent(parentId, this.config.consentPolicyVersion))) throw new PreconditionFailedException("agreement to the current data promise comes first");
    await this.passwords.require(parentId, password, res);
    const place = await this.store.joinClass(found.id, profileId, new Date(this.now()), MAX_CHILDREN);
    if (place === "full") throw new ConflictException("this class is full");
    if (place === "gone") throw new NotFoundException("this code does not work");
    return { joined: true, schoolName: found.schoolName, className: found.className };
  }

  @Get("class-memberships")
  async memberships(@Parent() { parentId }: AuthedParent) {
    await this.store.dropEndedClasses(new Date(this.now()));
    const places = await this.store.listMemberships(parentId);
    return { memberships: places.map(({ joinedAt, ...p }) => ({ ...p, joinedOn: localDay(joinedAt.toISOString(), this.config.utcOffsetMinutes) })) };
  }

  @Post("class-memberships/:id/leave")
  @HttpCode(200)
  async leave(@Parent() { parentId }: AuthedParent, @Param("id") id: string) {
    if (!(await this.store.leaveClass(parentId, idOr404(id)))) throw new NotFoundException();
    this.log.log(`deleted on request: class place ${id}`);
    return { left: true };
  }
}
