/**
 * Persistence port. Controllers depend on this interface only, so the
 * in-memory adapter (tests, demos) and the Postgres adapter are swappable.
 */
import type { AttemptEvent } from "@dunialab/mastery";

export interface Parent {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

export interface Consent {
  id: string;
  parentId: string;
  policyVersion: string;
  method: string;
  givenAt: Date;
}

export interface ChildProfile {
  id: string;
  parentId: string;
  nickname: string;
  grade: number;
  pinHash: string;
  createdAt: Date;
}

/** One phone's sign-in. It exists exactly as long as it is valid: ending it deletes it. */
export interface ParentSession {
  id: string;
  parentId: string;
}

export interface SchoolClass {
  id: string;
  teacherId: string;
  schoolName: string;
  className: string;
  grade: number;
  code: string | null;
  codeExpiresAt: Date | null;
  endsAt: Date;
  createdAt: Date;
}

/** A child in a class, as the parent sees it. */
export interface Membership {
  id: string;
  profileId: string;
  schoolName: string;
  className: string;
  joinedAt: Date;
}

/** A child in a class, as the teacher's table needs it: no child id and no parent. */
export interface ClassMember {
  id: string;
  nickname: string;
  joinedAt: Date;
  events: AttemptEvent[];
}

export class EmailTakenError extends Error {
  constructor() {
    super("email already registered");
  }
}

/** The child was deleted, perhaps while the request was under way. */
export class ProfileGoneError extends Error {
  constructor() {
    super("profile no longer exists");
  }
}

export interface Store {
  readonly kind: "memory" | "postgres";
  createParent(email: string, passwordHash: string): Promise<Parent>;
  findParentByEmail(email: string): Promise<Parent | null>;
  findParentById(parentId: string): Promise<Parent | null>;
  /**
   * Starts a sign-in, only if `passwordHash` is still the parent's: a sign-in that was checking the old
   * password while it was being changed must not survive the change. Null when it no longer is.
   */
  createSession(parentId: string, passwordHash: string, now: Date): Promise<ParentSession | null>;
  /** The sign-in, noted as used now; null when it was ended or unused for longer than `idleMs`. */
  useSession(sessionId: string, now: Date, idleMs: number): Promise<ParentSession | null>;
  endSession(sessionId: string): Promise<void>;
  /** @returns how many sign-ins were ended. */
  endAllSessions(parentId: string): Promise<number>;
  /**
   * All at once: replaces the password (only if `currentHash` is still in place), ends every other sign-in and
   * cancels any reset link. False when the password had already been changed by someone else.
   */
  changePassword(parentId: string, currentHash: string, newHash: string, keepSessionId: string): Promise<boolean>;
  /** Replaces any earlier link of this parent. Only a hash of the link's token is stored. */
  createPasswordReset(parentId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  /** All at once: uses up the link, sets the password and ends every sign-in. Null when the link is not valid. */
  usePasswordReset(tokenHash: string, newHash: string, now: Date): Promise<Parent | null>;
  addConsent(parentId: string, policyVersion: string, method: string): Promise<Consent>;
  hasConsent(parentId: string, policyVersion: string): Promise<boolean>;
  /** When this version was first agreed to, or null. */
  consentGivenAt(parentId: string, policyVersion: string): Promise<Date | null>;
  createProfile(parentId: string, p: { nickname: string; grade: number; pinHash: string }): Promise<ChildProfile>;
  listProfiles(parentId: string): Promise<ChildProfile[]>;
  /** Returns null when the profile does not exist OR belongs to another parent. */
  getProfile(parentId: string, profileId: string): Promise<ChildProfile | null>;
  /** Sets new secret pictures. False when the child is not this parent's. */
  setPictures(parentId: string, profileId: string, pinHash: string): Promise<boolean>;
  /** Deletes the child and every answer. False when the child is not this parent's. */
  deleteProfile(parentId: string, profileId: string): Promise<boolean>;
  /** Deletes the account and everything that belongs to it. */
  deleteParent(parentId: string): Promise<void>;
  /** Idempotent by eventId. Returns how many were newly inserted. Throws ProfileGoneError when a child was deleted. */
  insertEvents(packId: string, events: AttemptEvent[]): Promise<number>;
  listEvents(profileId: string, packId: string): Promise<AttemptEvent[]>;
  /** Deletes every class whose year is over. */
  dropEndedClasses(now: Date): Promise<void>;
  /** Null when the teacher already has `max` classes. */
  createClass(c: Omit<SchoolClass, "id">, max: number): Promise<SchoolClass | null>;
  listClasses(teacherId: string): Promise<(SchoolClass & { children: number })[]>;
  /** Null when the class does not exist OR is another teacher's. The same for the next three. */
  getClass(teacherId: string, classId: string): Promise<(SchoolClass & { children: number }) | null>;
  setClassCode(teacherId: string, classId: string, code: string | null, expiresAt: Date | null): Promise<boolean>;
  deleteClass(teacherId: string, classId: string): Promise<boolean>;
  removeMember(teacherId: string, classId: string, memberId: string): Promise<boolean>;
  /** Null when the code is unknown, stopped or old. */
  findClassByCode(code: string, now: Date): Promise<SchoolClass | null>;
  /** Joining twice is one place. "gone" when the class or the child was deleted meanwhile. */
  joinClass(classId: string, profileId: string, now: Date, max: number): Promise<"in" | "full" | "gone">;
  listMembers(classId: string, packId: string): Promise<ClassMember[]>;
  listMemberships(parentId: string): Promise<Membership[]>;
  /** False when the place is not one of this parent's children's. */
  leaveClass(parentId: string, membershipId: string): Promise<boolean>;
  close(): Promise<void>;
}
