import { randomInt } from "node:crypto";

/** No vowels (so no words), and no 0, 1, I, L, O, U or Y: a code is read aloud and copied from a blackboard. */
const LETTERS = "23456789BCDFGHJKMNPQRSTVWXZ";
const LENGTH = 8;

/** 27^8, about 280 thousand million: with the limit on tries, guessing one is hopeless. */
export function newClassCode(): string {
  const c = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

/** The code a person meant, or null when it cannot be one. */
export function readClassCode(typed: string): string | null {
  const c = typed.toUpperCase().replace(/[\s\p{Pd}]/gu, "");
  return c.length === LENGTH && [...c].every((x) => LETTERS.includes(x)) ? `${c.slice(0, 4)}-${c.slice(4)}` : null;
}

/** Midnight at the end of 31 December, local time. */
export function endOfYear(now: number, utcOffsetMinutes: number): Date {
  const offset = utcOffsetMinutes * 60_000;
  return new Date(Date.UTC(new Date(now + offset).getUTCFullYear() + 1, 0, 1) - offset);
}
