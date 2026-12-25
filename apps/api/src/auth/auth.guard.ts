import {
  createParamDecorator,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Store } from "../store/store.js";
import { CLOCK, STORE } from "../tokens.js";

export interface AuthedParent {
  parentId: string;
  sessionId: string;
}

/** A sign-in unused for this long ends (decision D4). */
export const SESSION_IDLE_MS = 30 * 24 * 60 * 60_000;

export interface TokenPayload {
  sub: string;
  typ: "parent";
  /** The sign-in's record: the token is only as valid as that record (ADR-0012). */
  sid: string;
}

@Injectable()
export class ParentAuthGuard implements CanActivate {
  private readonly log = new Logger("Auth");
  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly now: () => number,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; parent?: AuthedParent }>();
    const [scheme, token] = (req.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) throw new UnauthorizedException();
    // Tokens issued before sign-ins had records carry no `sid`: those parents sign in once more.
    const payload = await this.jwt.verifyAsync<Partial<TokenPayload>>(token).catch(() => null);
    if (payload?.typ !== "parent" || !payload.sid) throw new UnauthorizedException();
    let session;
    try {
      session = await this.store.useSession(payload.sid, new Date(this.now()), SESSION_IDLE_MS);
    } catch (err) {
      // Not being able to check a sign-in is not the same as it having ended: the app must not sign out.
      this.log.error(`could not check a sign-in: ${(err as Error).message}`);
      throw new ServiceUnavailableException();
    }
    if (!session || session.parentId !== payload.sub) throw new UnauthorizedException();
    req.parent = { parentId: session.parentId, sessionId: session.id };
    return true;
  }
}

/** Injects the authenticated parent into a handler parameter. */
export const Parent = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthedParent => {
  return ctx.switchToHttp().getRequest<{ parent: AuthedParent }>().parent;
});
