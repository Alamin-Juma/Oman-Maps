/** Thin, typed client for the DuniaLab API. `fetch` is injectable for tests. */
import type { ExplanationFeedback, ExplainTask, Locale } from "@dunialab/content";
import type { AttemptEvent, SkillState } from "@dunialab/mastery";
import { endsSession } from "./session.js";

export interface ReportLine {
  skillId: string;
  label: string;
  status: SkillState["status"];
  masteredThisWeek: boolean;
  needsSupport: boolean;
  attemptsThisWeek: number;
  correctThisWeek: number;
}

export interface Report {
  profile: { id: string; nickname: string };
  pack: { id: string; title: string };
  fromDay: string;
  toDay: string;
  activeDays: number;
  skillsMasteredThisWeek: number;
  skillsMasteredTotal: number;
  lines: ReportLine[];
  /** One thing for a parent and child to do together; null when the lessons have none. */
  activity: { skillId: string; text: string } | null;
}

export interface Profile {
  id: string;
  nickname: string;
  grade: number;
  /** Changes when the child's secret pictures change. */
  picturesTag: string;
}

/** A class as its teacher sees it. */
export interface SchoolClass {
  id: string;
  schoolName: string;
  className: string;
  grade: number;
  /** Null when no code works now. */
  code: string | null;
  codeExpiresAt: string | null;
  endsAt: string;
  children: number;
}

export interface ClassTable {
  class: SchoolClass;
  skills: { id: string; label: string; mastered: number }[];
  children: { memberId: string; nickname: string; joinedOn: string; latestAnswerOn: string | null; skills: Record<string, SkillState["status"]> }[];
  /** A skill most of the class has mastered. */
  goingWell?: string | null;
  /** Missing from an older server; null when the lessons have no warm-ups. */
  teachAgain?:
    | { kind: "warm-up"; share: "half-or-more" | "some"; skill: string; mixUp: string; minutes: number; steps: readonly string[]; listenFor: string }
    | { kind: "too-few"; needed: number }
    | { kind: "nothing" }
    | null;
}

/** What a parent sees of a class before deciding. */
export type FoundClass = Pick<SchoolClass, "schoolName" | "className" | "grade">;

export interface Membership {
  id: string;
  profileId: string;
  schoolName: string;
  className: string;
  joinedOn: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** How long a child waits for an online check before the phone checks by itself (decision D9). */
export const CHECK_WAIT_MS = 3_000;

export class DuniaApi {
  constructor(
    private readonly baseUrl: string,
    private readonly getToken: () => string | null,
    private readonly fetchImpl: typeof fetch = (...a) => fetch(...a),
    /** A mission never waits on the network: a stalled check must fail fast to the local checker. */
    private readonly checkTimeoutMs = CHECK_WAIT_MS,
    /**
     * Called when the server says a sign-in is over (a 401 on a protected call), with the token the
     * failed request was sent with, so the app ends only that sign-in (lib/session.ts, CR10).
     */
    private readonly onSessionExpired?: (failedToken: string | null) => void,
  ) {}

  private async call<T>(method: string, path: string, body?: unknown, timeoutMs = 15000): Promise<T> {
    const token = this.getToken();
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    // The status is known before the body finishes. A stalled or broken body must not delay sign-out.
    if (endsSession(res.status, path)) this.onSessionExpired?.(token);
    const text = res.ok ? await res.text() : await res.text().catch(() => "");
    // Decode leniently: a proxy can answer with plain text or HTML. An error keeps its real status,
    // and a 401 still ends the session whatever the body looks like (findings register CR11).
    let data: unknown;
    let readable = true;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      readable = false;
    }
    if (!res.ok) {
      const message = readable && data && typeof (data as { message?: unknown }).message === "string" ? (data as { message: string }).message : "";
      throw new ApiError(res.status, message || res.statusText || `HTTP ${res.status}`);
    }
    if (!readable) throw new ApiError(res.status, "The server sent an answer the app cannot read");
    // Every DuniaLab endpoint answers with a body. An empty "OK" (for example from a proxy) is not an
    // answer: treating it as one let a sync mark events as sent with no acknowledgement (CR92).
    if (data === undefined) throw new ApiError(res.status, "The server sent an empty answer");
    return data as T;
  }

  register = (email: string, password: string) => this.call<{ token: string }>("POST", "/v1/auth/register", { email, password });
  login = (email: string, password: string) => this.call<{ token: string }>("POST", "/v1/auth/login", { email, password });
  /** Ends this phone's sign-in on the server too, so a copied token stops working. */
  logout = () => this.call("POST", "/v1/auth/logout");
  /** Ends the sign-in on every phone, this one included. */
  logoutAll = () => this.call("POST", "/v1/auth/logout-all");
  changePassword = (currentPassword: string, newPassword: string) => this.call("POST", "/v1/auth/change-password", { currentPassword, newPassword });
  requestPasswordReset = (email: string, locale: Locale) => this.call("POST", "/v1/auth/password-reset", { email, locale });
  confirmPasswordReset = (token: string, newPassword: string) => this.call("POST", "/v1/auth/password-reset/confirm", { token, newPassword });
  /** The password is typed again: a child holding the phone must not be able to do these. */
  deleteAccount = (password: string) => this.call("POST", "/v1/auth/delete-account", { password });
  deleteProfile = (profileId: string, password: string) => this.call("POST", `/v1/profiles/${encodeURIComponent(profileId)}/delete`, { password });
  setPictures = (profileId: string, password: string, picturePin: string[]) => this.call<Profile>("POST", `/v1/profiles/${encodeURIComponent(profileId)}/pictures`, { password, picturePin });
  checkPictures = (profileId: string, picturePin: string[]) => this.call<{ right: boolean }>("POST", `/v1/profiles/${encodeURIComponent(profileId)}/pictures/check`, { picturePin });
  currentConsent = () => this.call<{ policyVersion: string; givenAt: string | null }>("GET", "/v1/consents/current");
  consent = (policyVersion: string) => this.call("POST", "/v1/consents", { policyVersion, accepted: true });
  profiles = () => this.call<Profile[]>("GET", "/v1/profiles");
  addProfile = (nickname: string, grade: number, picturePin: string[]) =>
    this.call<Profile>("POST", "/v1/profiles", { nickname, grade, picturePin });
  sync = (profileId: string, packId: string, events: AttemptEvent[]) =>
    this.call<{ accepted: number; duplicates: number; skills: SkillState[] }>("POST", "/v1/sync", { profileId, packId, events });
  /** One page of a child's synced events for a pack (durable learning Part B). */
  events = (profileId: string, packId: string, after?: string) =>
    this.call<{ events: AttemptEvent[]; next: string | null }>(
      "GET",
      `/v1/profiles/${encodeURIComponent(profileId)}/events?packId=${encodeURIComponent(packId)}${after ? `&after=${encodeURIComponent(after)}` : ""}`,
    );
  report = (profileId: string, packId: string, locale: Locale, week?: string) =>
    this.call<Report>(
      "GET",
      `/v1/profiles/${encodeURIComponent(profileId)}/report?packId=${encodeURIComponent(packId)}&locale=${locale}${week ? `&week=${week}` : ""}`,
    );

  /** `available` is false where classes are not switched on (decision D7). */
  classes = () => this.call<{ available: boolean; classes: SchoolClass[] }>("GET", "/v1/classes");
  createClass = (schoolName: string, className: string, grade: number) => this.call<SchoolClass>("POST", "/v1/classes", { schoolName, className, grade });
  newClassCode = (classId: string) => this.call<SchoolClass>("POST", `/v1/classes/${encodeURIComponent(classId)}/code`);
  stopClassCode = (classId: string) => this.call<SchoolClass>("POST", `/v1/classes/${encodeURIComponent(classId)}/code/stop`);
  closeClass = (classId: string, password: string) => this.call("POST", `/v1/classes/${encodeURIComponent(classId)}/close`, { password });
  removeFromClass = (classId: string, memberId: string) => this.call("POST", `/v1/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(memberId)}/remove`);
  classTable = (classId: string, packId: string, locale: Locale) =>
    this.call<ClassTable>("GET", `/v1/classes/${encodeURIComponent(classId)}/table?packId=${encodeURIComponent(packId)}&locale=${locale}`);
  lookAtClass = (code: string) => this.call<FoundClass>("POST", "/v1/class-codes/look", { code });
  /** The password is typed again: this shows a child's learning to someone else. */
  joinClass = (code: string, profileId: string, password: string) => this.call<{ schoolName: string; className: string }>("POST", "/v1/class-codes/join", { code, profileId, password });
  memberships = () => this.call<{ memberships: Membership[] }>("GET", "/v1/class-memberships");
  leaveClass = (membershipId: string) => this.call("POST", `/v1/class-memberships/${encodeURIComponent(membershipId)}/leave`);

  /** Online explanation check; the mission session falls back to the local checker on any error. */
  checkerFor = (packId: string) => (task: ExplainTask, answer: string, locale: Locale, attempt: number) =>
    this.call<ExplanationFeedback>("POST", "/v1/explanations/check", { packId, taskId: task.id, answer, locale, attempt }, this.checkTimeoutMs);
}
