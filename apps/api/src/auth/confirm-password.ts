/** Asks for the parent's password again before something that cannot be undone or that a child must not do. */
import { ForbiddenException, HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { AppConfig } from "../config.js";
import type { Parent, Store } from "../store/store.js";
import { ATTEMPT_LIMITER, CONFIG, STORE } from "../tokens.js";
import type { AttemptLimiter, LimitRule } from "./attempt-limiter.js";
import { verifySecret } from "./password.js";

/** The one thing used from the HTTP response: setting Retry-After. */
export interface HeaderSink {
  setHeader(name: string, value: string): unknown;
}

/** Refuse with 429 and a Retry-After header when any of the given limits is reached (findings register S9). */
export function refuseIfLimited(limiter: AttemptLimiter, res: HeaderSink, checks: [string, LimitRule][]) {
  const wait = Math.max(0, ...checks.map(([key, rule]) => limiter.retryAfterSeconds(key, rule)));
  if (wait > 0) {
    res.setHeader("Retry-After", String(wait));
    throw new HttpException("too many attempts; try again later", HttpStatus.TOO_MANY_REQUESTS);
  }
}

@Injectable()
export class PasswordConfirmation {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(ATTEMPT_LIMITER) private readonly limiter: AttemptLimiter,
  ) {}

  /** One count of wrong tries per parent, whatever the password was asked for. */
  async require(parentId: string, password: string, res: HeaderSink): Promise<Parent> {
    const limit = this.config.rateLimits.loginFailuresPerAccount;
    const key = `confirm-password:${parentId}`;
    refuseIfLimited(this.limiter, res, [[key, limit]]);
    const parent = await this.store.findParentById(parentId);
    // 403, not 401: the parent is signed in; only the password typed is wrong.
    if (!parent || !(await verifySecret(password, parent.passwordHash))) {
      this.limiter.record(key, limit);
      throw new ForbiddenException("the password is not right");
    }
    this.limiter.clear(key);
    return parent;
  }
}
