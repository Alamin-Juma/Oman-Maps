/**
 * Consent and child profiles.
 * Rule: no child profile can exist before the parent consents to the CURRENT
 * policy version (ODPC children's-data guidance; Data Protection Act 2019).
 */
import { Body, Controller, ForbiddenException, Get, HttpCode, Inject, Logger, NotFoundException, Param, Post, Res, UseGuards } from "@nestjs/common";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import { parse } from "../common/zod.js";
import type { AttemptLimiter } from "../auth/attempt-limiter.js";
import { Parent, ParentAuthGuard, type AuthedParent } from "../auth/auth.guard.js";
import { PasswordConfirmation, refuseIfLimited, type HeaderSink } from "../auth/confirm-password.js";
import type { ChildProfile, Store } from "../store/store.js";
import { ATTEMPT_LIMITER, CONFIG, STORE } from "../tokens.js";
import { hashPictures, PicturePin, picturesRight, picturesTag } from "./pictures.js";

const ConsentBody = z.object({ policyVersion: z.string().min(1), accepted: z.literal(true) }).strict();

const ProfileBody = z
  .object({
    nickname: z.string().trim().min(1).max(24),
    grade: z.number().int().min(1).max(12),
    picturePin: PicturePin,
  })
  .strict(); // strict: unknown fields (dateOfBirth, photoUrl, ...) are rejected, not ignored

const PicturesBody = z.object({ picturePin: PicturePin }).strict();
const NewPicturesBody = z.object({ password: z.string().min(1).max(200), picturePin: PicturePin }).strict();
const PasswordBody = z.object({ password: z.string().min(1).max(200) }).strict();

export function publicProfile(p: ChildProfile) {
  return { id: p.id, nickname: p.nickname, grade: p.grade, createdAt: p.createdAt.toISOString(), picturesTag: picturesTag(p.pinHash) };
}

@Controller("v1")
@UseGuards(ParentAuthGuard)
export class FamilyController {
  private readonly log = new Logger("Family");

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(ATTEMPT_LIMITER) private readonly limiter: AttemptLimiter,
    @Inject(PasswordConfirmation) private readonly passwords: PasswordConfirmation,
  ) {}

  @Post("consents")
  async consent(@Parent() parent: AuthedParent, @Body() body: unknown) {
    const { policyVersion } = parse(ConsentBody, body);
    if (policyVersion !== this.config.consentPolicyVersion) {
      throw new ForbiddenException(`consent must be for the current policy (${this.config.consentPolicyVersion})`);
    }
    const c = await this.store.addConsent(parent.parentId, policyVersion, "in-app-explicit");
    return { id: c.id, policyVersion: c.policyVersion, givenAt: c.givenAt.toISOString() };
  }

  /** Which policy applies now, and when this parent agreed to it (findings register S5). */
  @Get("consents/current")
  async currentConsent(@Parent() parent: AuthedParent) {
    const policyVersion = this.config.consentPolicyVersion;
    return { policyVersion, givenAt: (await this.store.consentGivenAt(parent.parentId, policyVersion))?.toISOString() ?? null };
  }

  /** 404 for anyone else's child: a stranger must not learn that the child exists. */
  private async ownChild(parentId: string, profileId: string): Promise<ChildProfile> {
    const child = z.string().uuid().safeParse(profileId).success ? await this.store.getProfile(parentId, profileId) : null;
    if (!child) throw new NotFoundException("profile not found");
    return child;
  }

  /** Asked once by a new phone, which then checks by itself with no connection. */
  @Post("profiles/:id/pictures/check")
  @HttpCode(200)
  async checkPictures(@Parent() parent: AuthedParent, @Param("id") id: string, @Body() body: unknown, @Res({ passthrough: true }) res: HeaderSink) {
    const { picturePin } = parse(PicturesBody, body);
    const child = await this.ownChild(parent.parentId, id);
    const limit = this.config.rateLimits.pictureChecksPerChild;
    const key = `pictures:${child.id}`;
    refuseIfLimited(this.limiter, res, [[key, limit]]);
    // Counted before the check, so tries sent together cannot all slip through.
    this.limiter.record(key, limit);
    const right = await picturesRight(picturePin, child.pinHash);
    if (right) this.limiter.clear(key);
    return { right };
  }

  @Post("profiles/:id/pictures")
  @HttpCode(200)
  async setPictures(@Parent() parent: AuthedParent, @Param("id") id: string, @Body() body: unknown, @Res({ passthrough: true }) res: HeaderSink) {
    const { password, picturePin } = parse(NewPicturesBody, body);
    const child = await this.ownChild(parent.parentId, id);
    await this.passwords.require(parent.parentId, password, res);
    const pinHash = await hashPictures(picturePin);
    if (!(await this.store.setPictures(parent.parentId, child.id, pinHash))) throw new NotFoundException("profile not found");
    this.limiter.clear(`pictures:${child.id}`);
    return publicProfile({ ...child, pinHash });
  }

  /** The child and every answer, at once (decision D1). It cannot be undone. */
  @Post("profiles/:id/delete")
  @HttpCode(200)
  async deleteProfile(@Parent() parent: AuthedParent, @Param("id") id: string, @Body() body: unknown, @Res({ passthrough: true }) res: HeaderSink) {
    const { password } = parse(PasswordBody, body);
    const child = await this.ownChild(parent.parentId, id);
    await this.passwords.require(parent.parentId, password, res);
    if (!(await this.store.deleteProfile(parent.parentId, child.id))) throw new NotFoundException("profile not found");
    // The id only, so a restored backup can be cleaned again (docs/engineering/runbook.md).
    this.log.log(`deleted on request: child ${child.id}`);
    return { deleted: true };
  }

  @Post("profiles")
  async createProfile(@Parent() parent: AuthedParent, @Body() body: unknown) {
    const input = parse(ProfileBody, body);
    if (!(await this.store.hasConsent(parent.parentId, this.config.consentPolicyVersion))) {
      throw new ForbiddenException("parental consent is required before creating a child profile");
    }
    const profile = await this.store.createProfile(parent.parentId, {
      nickname: input.nickname,
      grade: input.grade,
      pinHash: await hashPictures(input.picturePin),
    });
    return publicProfile(profile);
  }

  @Get("profiles")
  async listProfiles(@Parent() parent: AuthedParent) {
    return (await this.store.listProfiles(parent.parentId)).map(publicProfile);
  }
}
