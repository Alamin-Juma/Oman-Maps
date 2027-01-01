import { computeSkillStates, DEFAULT_RULES, localDay, type SkillStatus } from "@dunialab/mastery";
import type { ClassMember } from "../store/store.js";

export interface ClassTable {
  skills: { id: string; label: string; mastered: number }[];
  children: { memberId: string; nickname: string; joinedOn: string; latestAnswerOn: string | null; skills: Record<string, SkillStatus> }[];
}

/** What a teacher sees, and all of it: a status in words per skill. Listed by nickname, never by how a child is doing. */
export function classTable(members: readonly ClassMember[], skills: readonly { id: string; label: string }[], at: { utcOffsetMinutes: number; today: string }): ClassTable {
  const ids = skills.map((s) => s.id);
  const day = (iso: string) => localDay(iso, at.utcOffsetMinutes);
  const children = [...members]
    .sort((a, b) => a.nickname.localeCompare(b.nickname, "en", { sensitivity: "base" }) || a.joinedAt.getTime() - b.joinedAt.getTime())
    .map((m) => {
      const states = computeSkillStates(m.events, { ...DEFAULT_RULES, utcOffsetMinutes: at.utcOffsetMinutes }, ids);
      const latest = m.events.map((e) => day(e.occurredAt)).sort().at(-1);
      return {
        memberId: m.id,
        nickname: m.nickname,
        joinedOn: day(m.joinedAt.toISOString()),
        // A phone's clock can be wrong; the future is never the answer.
        latestAnswerOn: latest === undefined ? null : latest > at.today ? at.today : latest,
        skills: Object.fromEntries(ids.map((id) => [id, states[id]!.status])),
      };
    });
  return { skills: skills.map((s) => ({ ...s, mastered: children.filter((c) => c.skills[s.id] === "mastered").length })), children };
}
