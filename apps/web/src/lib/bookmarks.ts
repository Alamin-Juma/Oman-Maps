/**
 * Small records that stay on this phone (docs/briefs/break-and-resume.md): each child's place in unfinished
 * missions, how long each child has just been playing, the challenges done at home, and the regions found on a map. Never synced and
 * never shown to a parent.
 * A record that cannot be read or saved is simply absent: the app then behaves as if there were none.
 */
import { PLAY_RULES, type Bookmark, type FoundRecord, type PlayTime } from "@dunialab/mission";
import type { KeyValueStorage } from "./queue.js";

const PLACES = "dunialab.places.v1";
const PLAY = "dunialab.play.v1";
const HOME = "dunialab.home.v1";
const REGIONS = "dunialab.regions.v1";

type Place = Bookmark & { profileId: string; packId: string };
type Play = PlayTime & { profileId: string };
type Done = { profileId: string; packId: string; challengeId: string };
type Found = FoundRecord & { profileId: string; atlasId: string };

const record = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const isPlace = (x: unknown): x is Place =>
  record(x) && [x.profileId, x.packId, x.missionId, x.missionCode].every((v) => typeof v === "string") &&
  Array.isArray(x.eventIds) && x.eventIds.every((v) => typeof v === "string") &&
  (x.hint === null || (record(x.hint) && typeof x.hint.taskId === "string" && typeof x.hint.hintId === "string"));
const isPlay = (x: unknown): x is Play =>
  record(x) && typeof x.profileId === "string" && typeof x.away === "boolean" && [x.activeMs, x.lastAt, x.nextBreakMs].every((v) => Number.isFinite(v));

const isDone = (x: unknown): x is Done => record(x) && [x.profileId, x.packId, x.challengeId].every((v) => typeof v === "string");

const strings = (x: unknown) => Array.isArray(x) && x.every((v) => typeof v === "string");
const isFound = (x: unknown): x is Found => record(x) && typeof x.profileId === "string" && typeof x.atlasId === "string" && strings(x.found) && strings(x.missed);

function readList<T>(storage: KeyValueStorage, key: string, valid: (x: unknown) => x is T): T[] {
  try {
    const list: unknown = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];
  }
}
/** False when the phone's storage is full or blocked. */
function save(storage: KeyValueStorage, key: string, list: unknown[]): boolean {
  try {
    return storage.setItem(key, JSON.stringify(list)) !== false;
  } catch {
    return false;
  }
}

export function readPlace(storage: KeyValueStorage, profileId: string, packId: string, missionId: string): Bookmark | null {
  return readList(storage, PLACES, isPlace).find((p) => p.profileId === profileId && p.packId === packId && p.missionId === missionId) ?? null;
}
export function savePlace(storage: KeyValueStorage, profileId: string, packId: string, bookmark: Bookmark): void {
  const others = readList(storage, PLACES, isPlace).filter((p) => !(p.profileId === profileId && p.packId === packId && p.missionId === bookmark.missionId));
  save(storage, PLACES, [...others, { ...bookmark, profileId, packId }]);
}

export function readPlay(storage: KeyValueStorage, profileId: string): PlayTime | null {
  return readList(storage, PLAY, isPlay).find((p) => p.profileId === profileId) ?? null;
}
/** Anything older than a rest no longer matters, so it is not kept. */
export function savePlay(storage: KeyValueStorage, profileId: string, time: PlayTime): void {
  const others = readList(storage, PLAY, isPlay).filter((p) => p.profileId !== profileId && Math.abs(time.lastAt - p.lastAt) < PLAY_RULES.restMs);
  save(storage, PLAY, [...others, { ...time, profileId }]);
}

/** The challenges this child says they did at home. Never sent, and never part of mastery. */
export function readDone(storage: KeyValueStorage, profileId: string, packId: string): string[] {
  return readList(storage, HOME, isDone).filter((d) => d.profileId === profileId && d.packId === packId).map((d) => d.challengeId);
}
export function saveDone(storage: KeyValueStorage, profileId: string, packId: string, challengeId: string): void {
  if (readDone(storage, profileId, packId).includes(challengeId)) return;
  save(storage, HOME, [...readList(storage, HOME, isDone), { profileId, packId, challengeId }]);
}

/** What this child can find on a map of regions. Practice only: never sent, and never part of mastery. */
export function readFound(storage: KeyValueStorage, profileId: string, atlasId: string): FoundRecord {
  const own = readList(storage, REGIONS, isFound).find((f) => f.profileId === profileId && f.atlasId === atlasId);
  return { found: own?.found ?? [], missed: own?.missed ?? [] };
}
export function saveFound(storage: KeyValueStorage, profileId: string, atlasId: string, { found, missed }: FoundRecord): boolean {
  const others = readList(storage, REGIONS, isFound).filter((f) => !(f.profileId === profileId && f.atlasId === atlasId));
  return save(storage, REGIONS, [...others, { profileId, atlasId, found, missed }]);
}

/** The guest turned out to be this child: everything moves, as the answers do. What the child already has of their own stays. */
export function adoptRecords(storage: KeyValueStorage, guestId: string, profileId: string): void {
  const places = readList(storage, PLACES, isPlace);
  for (const p of places) if (p.profileId === guestId && !readPlace(storage, profileId, p.packId, p.missionId)) savePlace(storage, profileId, p.packId, p);
  const time = readPlay(storage, guestId);
  if (time && !readPlay(storage, profileId)) savePlay(storage, profileId, time);
  for (const d of readList(storage, HOME, isDone)) if (d.profileId === guestId) saveDone(storage, profileId, d.packId, d.challengeId);
  const regions = readList(storage, REGIONS, isFound);
  for (const f of regions) if (f.profileId === guestId && !regions.some((o) => o.profileId === profileId && o.atlasId === f.atlasId)) saveFound(storage, profileId, f.atlasId, f);
  removeRecords(storage, guestId);
}

/** A learner's data is being deleted from this phone (decision D1). */
export function removeRecords(storage: KeyValueStorage, profileId: string): void {
  save(storage, PLACES, readList(storage, PLACES, isPlace).filter((p) => p.profileId !== profileId));
  save(storage, PLAY, readList(storage, PLAY, isPlay).filter((p) => p.profileId !== profileId));
  save(storage, HOME, readList(storage, HOME, isDone).filter((d) => d.profileId !== profileId));
  save(storage, REGIONS, readList(storage, REGIONS, isFound).filter((f) => f.profileId !== profileId));
}
