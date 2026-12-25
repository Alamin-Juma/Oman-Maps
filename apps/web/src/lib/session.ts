/**
 * One parent's sign-in on this device, as a scope (findings register S7).
 *
 * On a shared family phone, an answer that was requested before sign-out can arrive after it.
 * Anything that puts server data on screen is wrapped with `guard`; once the session ends, those
 * late answers are dropped instead of bringing the previous family's data back.
 */
export class SessionScope {
  private generation = 0;

  /** Changes every time a session ends. */
  get current(): number {
    return this.generation;
  }

  /** End the current session: every guard created before this point stops doing anything. */
  end(): void {
    this.generation++;
  }

  /** Wrap a callback so it runs only while the session it was created in is still current. */
  guard<A extends unknown[]>(fn: (...args: A) => void): (...args: A) => void {
    const created = this.generation;
    return (...args: A) => {
      if (created === this.generation) fn(...args);
    };
  }
}

/** Apply an asynchronous result only while the mission that started it is still active. */
export async function applyInMissionScope<T>(pending: Promise<T>, isCurrent: () => boolean, apply: (result: T) => void): Promise<void> {
  const result = await pending;
  if (isCurrent()) apply(result);
}

const SIGNED_OUT_PATHS = ["/v1/auth/login", "/v1/auth/register", "/v1/auth/password-reset", "/v1/auth/password-reset/confirm"];

/**
 * True when a failed request means the sign-in itself is over (findings register S8): a 401 from
 * any protected call. A 401 from a form used while signed out is only a wrong password, and a 403 is
 * a refusal by a signed-in parent; neither ends the session.
 */
export function endsSession(status: number, path: string): boolean {
  return status === 401 && !SIGNED_OUT_PATHS.includes(path);
}

/**
 * Does a 401 for the sign-in `failedToken` end the session that is current now (findings register
 * CR10)? Only if it is the same sign-in: a late answer to a request sent with an older token must
 * not sign out the parent who signed in since. Nothing to end when nobody is signed in.
 */
export function expiryApplies(failedToken: string | null, currentToken: string | null): boolean {
  return currentToken !== null && failedToken === currentToken;
}
