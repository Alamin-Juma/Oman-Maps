import { createHash, randomBytes } from "node:crypto";
import { Body, ConflictException, Controller, ForbiddenException, GoneException, HttpCode, HttpException, HttpStatus, Inject, Ip, Logger, NotImplementedException, Post, Res, UnauthorizedException, UseGuards } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { z } from "zod";
import { parse } from "../common/zod.js";
import type { AppConfig } from "../config.js";
import { EmailTakenError, type Store } from "../store/store.js";
import { ATTEMPT_LIMITER, CLOCK, CONFIG, MAILER, STORE } from "../tokens.js";
import { Parent, ParentAuthGuard, type AuthedParent, type TokenPayload } from "./auth.guard.js";
import type { Mailer } from "./mailer.js";
import type { AttemptLimiter, LimitRule } from "./attempt-limiter.js";
import { hashSecret, verifySecret } from "./password.js";

/** The one thing used from the HTTP response: setting Retry-After. */
interface HeaderSink {
  setHeader(name: string, value: string): unknown;
}

const Email = z.string().email().max(254).transform((e) => e.trim().toLowerCase());
const Password = z.string().min(10).max(200);
const Credentials = z.object({ email: Email, password: Password }).strict();
const PasswordChange = z.object({ currentPassword: z.string().min(1).max(200), newPassword: Password }).strict();
const ResetRequest = z.object({ email: Email, locale: z.enum(["en", "sw"]).default("en") }).strict();
const ResetConfirm = z.object({ token: z.string().min(1).max(200), newPassword: Password }).strict();

const RESET_LINK_MINUTES = 30;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

@Controller("v1/auth")
export class AuthController {
  private readonly log = new Logger("Auth");

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(ATTEMPT_LIMITER) private readonly limiter: AttemptLimiter,
    @Inject(MAILER) private readonly mailer: Mailer | null,
    @Inject(CLOCK) private readonly now: () => number,
  ) {}

  /** The only place a sign-in starts. Refused when the password changed while it was being checked. */
  private async startSession(parent: { id: string; passwordHash: string }) {
    const session = await this.store.createSession(parent.id, parent.passwordHash, new Date(this.now()));
    if (!session) throw new UnauthorizedException();
    return { token: await this.jwt.signAsync({ sub: parent.id, typ: "parent", sid: session.id } satisfies TokenPayload) };
  }

  /**
   * Refuse with 429 and a Retry-After header when any of the given limits is reached
   * (findings register S9). Checked BEFORE any password work, so refusals stay cheap.
   */
  private refuseIfLimited(res: HeaderSink, checks: [string, LimitRule][]) {
    const wait = Math.max(0, ...checks.map(([key, rule]) => this.limiter.retryAfterSeconds(key, rule)));
    if (wait > 0) {
      res.setHeader("Retry-After", String(wait));
      throw new HttpException("too many attempts; try again later", HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  @Post("register")
  async register(@Body() body: unknown, @Ip() ip: string, @Res({ passthrough: true }) res: HeaderSink) {
    const limits = this.config.rateLimits;
    const address = `register:${ip}`;
    this.refuseIfLimited(res, [[address, limits.registrationsPerAddress]]);
    const { email, password } = parse(Credentials, body);
    this.limiter.record(address, limits.registrationsPerAddress);
    try {
      return await this.startSession(await this.store.createParent(email, await hashSecret(password)));
    } catch (err) {
      if (err instanceof EmailTakenError) throw new ConflictException("email already registered");
      throw err;
    }
  }

  @Post("login")
  @HttpCode(200)
  async login(@Body() body: unknown, @Ip() ip: string, @Res({ passthrough: true }) res: HeaderSink) {
    const limits = this.config.rateLimits;
    const { email, password } = parse(Credentials, body);
    const account = `login-account:${email}`;
    const address = `login-address:${ip}`;
    this.refuseIfLimited(res, [
      [account, limits.loginFailuresPerAccount],
      [address, limits.loginAttemptsPerAddress],
    ]);
    this.limiter.record(address, limits.loginAttemptsPerAddress);
    const parent = await this.store.findParentByEmail(email);
    // Same error for unknown email and wrong password: do not reveal which accounts exist.
    if (!parent || !(await verifySecret(password, parent.passwordHash))) {
      this.limiter.record(account, limits.loginFailuresPerAccount);
      throw new UnauthorizedException();
    }
    this.limiter.clear(account);
    return this.startSession(parent);
  }

  @Post("logout")
  @HttpCode(200)
  @UseGuards(ParentAuthGuard)
  async logout(@Parent() { sessionId }: AuthedParent) {
    await this.store.endSession(sessionId);
    return { ended: 1 };
  }

  /** Every phone, this one included. */
  @Post("logout-all")
  @HttpCode(200)
  @UseGuards(ParentAuthGuard)
  async logoutAll(@Parent() { parentId }: AuthedParent) {
    return { ended: await this.store.endAllSessions(parentId) };
  }

  @Post("change-password")
  @HttpCode(200)
  @UseGuards(ParentAuthGuard)
  async changePassword(@Body() body: unknown, @Parent() { parentId, sessionId }: AuthedParent, @Res({ passthrough: true }) res: HeaderSink) {
    const { currentPassword, newPassword } = parse(PasswordChange, body);
    const limit = this.config.rateLimits.loginFailuresPerAccount;
    const key = `change-password:${parentId}`;
    this.refuseIfLimited(res, [[key, limit]]);
    const parent = await this.store.findParentById(parentId);
    // 403, not 401: the parent is signed in; only the password typed is wrong.
    if (!parent || !(await verifySecret(currentPassword, parent.passwordHash))) {
      this.limiter.record(key, limit);
      throw new ForbiddenException();
    }
    if (!(await this.store.changePassword(parentId, parent.passwordHash, await hashSecret(newPassword), sessionId))) throw new ForbiddenException();
    this.limiter.clear(key);
    return { changed: true };
  }

  /** The answer never depends on whether the email has an account, and never waits for the email. */
  @Post("password-reset")
  @HttpCode(202)
  async requestReset(@Body() body: unknown, @Ip() ip: string, @Res({ passthrough: true }) res: HeaderSink) {
    const { mailer } = this;
    if (!mailer) throw new NotImplementedException("password reset is not available yet");
    const limits = this.config.rateLimits;
    const address = `reset:${ip}`;
    this.refuseIfLimited(res, [[address, limits.resetsPerAddress]]);
    const { email, locale } = parse(ResetRequest, body);
    this.limiter.record(address, limits.resetsPerAddress);
    const account = `reset-account:${email}`;
    if (this.limiter.retryAfterSeconds(account, limits.resetEmailsPerAccount) === 0) {
      this.limiter.record(account, limits.resetEmailsPerAccount);
      void this.sendReset(mailer, email, locale).catch((err: Error) => this.log.error(`a password-reset email was not sent: ${err.message}`));
    }
    return { requested: true };
  }

  private async sendReset(mailer: Mailer, email: string, locale: "en" | "sw") {
    const parent = await this.store.findParentByEmail(email);
    if (!parent) return;
    const token = randomBytes(32).toString("base64url");
    await this.store.createPasswordReset(parent.id, hashToken(token), new Date(this.now() + RESET_LINK_MINUTES * 60_000));
    // After "#" the browser keeps the token to itself: it never reaches a web server's log.
    const link = `${this.config.appUrl.replace(/\/$/, "")}/#reset=${token}`;
    await mailer.send(
      locale === "sw"
        ? { to: parent.email, subject: "Weka nenosiri jipya la DuniaLab", text: `Fungua kiungo hiki uweke nenosiri jipya. Kinafanya kazi mara moja, kwa dakika ${RESET_LINK_MINUTES}.\n\n${link}\n\nKama hukuomba hili, puuza barua hii. Nenosiri lako halijabadilika.` }
        : { to: parent.email, subject: "Set a new DuniaLab password", text: `Open this link to set a new password. It works once, for ${RESET_LINK_MINUTES} minutes.\n\n${link}\n\nIf you did not ask for this, ignore this email. Your password has not changed.` },
    );
  }

  /** Does not sign in: a sign-in starts in one place only, with the new password. */
  @Post("password-reset/confirm")
  @HttpCode(200)
  async confirmReset(@Body() body: unknown, @Ip() ip: string, @Res({ passthrough: true }) res: HeaderSink) {
    const limits = this.config.rateLimits;
    const address = `reset:${ip}`;
    this.refuseIfLimited(res, [[address, limits.resetsPerAddress]]);
    const { token, newPassword } = parse(ResetConfirm, body);
    this.limiter.record(address, limits.resetsPerAddress);
    const parent = await this.store.usePasswordReset(hashToken(token), await hashSecret(newPassword), new Date(this.now()));
    if (!parent) throw new GoneException("this link has expired or was already used");
    // Someone locked out by wrong guesses has just proved the account is theirs.
    this.limiter.clear(`login-account:${parent.email}`);
    return { changed: true };
  }
}
