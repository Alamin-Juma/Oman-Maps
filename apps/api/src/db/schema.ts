/**
 * Database schema. Data minimisation is a design rule: there is deliberately
 * no column for a child's real name, date of birth, photo, location or voice.
 * Adding one requires a DPIA update and an ADR.
 */
import { boolean, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const parents = pgTable("parents", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per phone signed in (ADR-0012). No device name or address is stored. Ending a sign-in deletes the row.
 */
export const parentSessions = pgTable(
  "parent_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id")
      .notNull()
      .references(() => parents.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("parent_sessions_parent_idx").on(t.parentId)],
);

/** At most one open reset link per parent. The link's token itself is never stored, only its hash. */
export const passwordResets = pgTable("password_resets", {
  parentId: uuid("parent_id")
    .primaryKey()
    .references(() => parents.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const consents = pgTable(
  "consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id")
      .notNull()
      .references(() => parents.id, { onDelete: "cascade" }),
    policyVersion: text("policy_version").notNull(),
    method: text("method").notNull(),
    givenAt: timestamp("given_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("consents_parent_idx").on(t.parentId)],
);

export const childProfiles = pgTable(
  "child_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id")
      .notNull()
      .references(() => parents.id, { onDelete: "cascade" }),
    nickname: text("nickname").notNull(),
    grade: integer("grade").notNull(),
    pinHash: text("pin_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("child_profiles_parent_idx").on(t.parentId)],
);

/** Append-only learning event log. Mastery is derived from it, never stored. */
export const learningEvents = pgTable(
  "learning_events",
  {
    /** Client-generated UUID: the idempotency key for offline sync. */
    eventId: uuid("event_id").primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => childProfiles.id, { onDelete: "cascade" }),
    packId: text("pack_id").notNull(),
    skillId: text("skill_id").notNull(),
    taskId: text("task_id").notNull(),
    kind: text("kind").notNull(),
    correct: boolean("correct").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    context: text("context").notNull(),
    checkedBy: text("checked_by"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("learning_events_profile_pack_idx").on(t.profileId, t.packId, t.occurredAt)],
);

/**
 * A teacher's class (ADR-0014). The teacher is an ordinary account. The school is written about the class, never about a child.
 */
export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => parents.id, { onDelete: "cascade" }),
    schoolName: text("school_name").notNull(),
    className: text("class_name").notNull(),
    grade: integer("grade").notNull(),
    /** Null when the teacher stopped it. Shown again to the teacher, so it is not hashed; it lasts 14 days. */
    code: text("code").unique(),
    codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }),
    /** The class is deleted after this: a teacher who left without closing it loses access. */
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("classes_teacher_idx").on(t.teacherId), index("classes_ends_idx").on(t.endsAt)],
);

/** A child in a class, put there by the parent. The row is the permission: without it the teacher sees nothing. */
export const classMembers = pgTable(
  "class_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => childProfiles.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull(),
  },
  (t) => [unique("class_members_once").on(t.classId, t.profileId), index("class_members_profile_idx").on(t.profileId)],
);
