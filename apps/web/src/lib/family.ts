/**
 * The signed-in family's children, kept on the phone so a child can open the app with no connection
 * (docs/briefs/shared-phone.md, decision D5).
 *
 * The phone keeps a salted hash of each child's three pictures, never the pictures. With only 220 choices this is a
 * fence between siblings, not protection from someone who controls the phone.
 */
import type { Profile } from "./api.js";
import { safeStorage, type KeyValueStorage } from "./queue.js";

const KEY = "dunialab.family.v1";
const TRIES = 3;
const WAIT_MS = 30_000;
const ROUNDS = 100_000;
/** Out of sight for this long, the app asks again who is playing. */
export const LOCK_AFTER_MS = 10 * 60_000;

interface SavedChild extends Profile {
  /** Present once the pictures were chosen or checked on this phone. */
  secret?: { salt: string; hash: string };
  wrong?: number;
  waitUntil?: number;
}
interface Saved {
  children: SavedChild[];
  /** Deleted from the account on another phone; their answers may still be on this one. */
  gone: { id: string; nickname: string }[];
}

export type Opening = { kind: "right" } | { kind: "wrong" } | { kind: "wait"; seconds: number } | { kind: "needs-connection" };

const text = (x: unknown): x is string => typeof x === "string";
const isChild = (x: unknown): x is SavedChild => {
  const c = x as SavedChild | null;
  return typeof c === "object" && c !== null && text(c.id) && text(c.nickname) && text(c.picturesTag) && Number.isInteger(c.grade) && (c.secret === undefined || (text(c.secret?.salt) && text(c.secret?.hash)));
};

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hashOf(pictures: readonly string[], salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode([...pictures].sort().join("|")), "PBKDF2", false, ["deriveBits"]);
  return encode(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, key, 256)));
}

export const shouldLock = (hiddenAt: number | null, now: number): boolean => hiddenAt !== null && now - hiddenAt >= LOCK_AFTER_MS;

export class Family {
  private readonly storage: Required<KeyValueStorage>;
  /** Used for this page only when the phone cannot save. */
  private unsaved: Saved | null = null;

  constructor(storage: KeyValueStorage) {
    this.storage = safeStorage(storage);
  }

  /** Read every time: another tab may have changed it. */
  private read(): Saved {
    if (this.unsaved) return this.unsaved;
    try {
      const saved = JSON.parse(this.storage.getItem(KEY) ?? "{}") as Partial<Saved>;
      return {
        children: Array.isArray(saved.children) ? saved.children.filter(isChild) : [],
        gone: Array.isArray(saved.gone) ? saved.gone.filter((g) => text(g?.id) && text(g?.nickname)) : [],
      };
    } catch {
      return { children: [], gone: [] };
    }
  }
  private write(saved: Saved) {
    this.unsaved = this.storage.setItem(KEY, JSON.stringify(saved)) ? null : saved;
  }
  private change(id: string, changes: Partial<SavedChild>) {
    const saved = this.read();
    this.write({ ...saved, children: saved.children.map((c) => (c.id === id ? { ...c, ...changes } : c)) });
  }

  get children(): Profile[] {
    return this.read().children.map(({ id, nickname, grade, picturesTag }) => ({ id, nickname, grade, picturesTag }));
  }
  get deletedElsewhere(): { id: string; nickname: string }[] {
    return this.read().gone;
  }

  /** The server's list is the truth. Pictures are remembered only while they are still the current ones. */
  update(list: readonly Profile[]) {
    const { children, gone } = this.read();
    const missing = children.filter((c) => !list.some((p) => p.id === c.id)).map(({ id, nickname }) => ({ id, nickname }));
    this.write({
      children: list.map((p) => {
        const known = children.find((c) => c.id === p.id && c.picturesTag === p.picturesTag);
        return { ...known, id: p.id, nickname: p.nickname, grade: p.grade, picturesTag: p.picturesTag };
      }),
      gone: [...gone.filter((g) => !missing.some((m) => m.id === g.id)), ...missing],
    });
  }

  /** The right pictures, just chosen or just checked. */
  async remember(id: string, pictures: readonly string[]): Promise<void> {
    if (!globalThis.crypto?.subtle) return; // an old browser: the server checks every time
    const salt = crypto.getRandomValues(new Uint8Array(16));
    this.change(id, { secret: { salt: encode(salt), hash: await hashOf(pictures, salt) }, wrong: 0, waitUntil: 0 });
  }

  /** Are these the child's pictures? `ask` puts the question to the server, for a phone that does not know them yet. */
  async open(id: string, pictures: readonly string[], now: number, ask: (pictures: string[]) => Promise<boolean>): Promise<Opening> {
    const child = this.read().children.find((c) => c.id === id);
    if (!child) return { kind: "wrong" };
    const left = (child.waitUntil ?? 0) - now;
    if (left > 0 && left <= WAIT_MS) return { kind: "wait", seconds: Math.ceil(left / 1000) }; // more: the clock was moved back
    let right: boolean;
    if (child.secret && globalThis.crypto?.subtle) {
      right = (await hashOf(pictures, decode(child.secret.salt))) === child.secret.hash;
    } else {
      try {
        right = await ask([...pictures]);
      } catch {
        return { kind: "needs-connection" };
      }
      if (right) await this.remember(id, pictures);
    }
    if (right) {
      this.change(id, { wrong: 0, waitUntil: 0 });
      return { kind: "right" };
    }
    const wrong = (this.read().children.find((c) => c.id === id)?.wrong ?? 0) + 1;
    if (wrong < TRIES) {
      this.change(id, { wrong });
      return { kind: "wrong" };
    }
    this.change(id, { wrong: 0, waitUntil: now + WAIT_MS });
    return { kind: "wait", seconds: WAIT_MS / 1000 };
  }

  /** This child is no longer on this phone. */
  forget(id: string) {
    const { children, gone } = this.read();
    this.write({ children: children.filter((c) => c.id !== id), gone: gone.filter((g) => g.id !== id) });
  }
  clear() {
    this.unsaved = null;
    this.storage.removeItem(KEY);
  }
}

/** Removes everything DuniaLab saved on this phone. Anything still in memory goes with the page: reload it afterwards. */
export function erasePhone(store: Pick<Storage, "length" | "key" | "removeItem">): void {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
  for (const key of keys) if (key?.startsWith("dunialab.")) store.removeItem(key);
}
