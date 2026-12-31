/**
 * Offline-first event queue (Tier C). Mirrors what the Unity app does on the phone:
 * every AttemptEvent is written locally first; sync later sends the unsynced ones.
 * Synced events are kept so progress still shows offline.
 *
 * Ownership (shared family phone, PR #1 review): an event's profileId never changes once
 * it belongs to a child. Only GUEST events (played before a parent linked the device, under
 * the current session's guest id) can be adopted, once, by the first child they are linked to.
 */
import type { AttemptEvent } from "@dunialab/mastery";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  /** Throws, or returns `false`, when the write did not happen (full or blocked storage). */
  setItem(key: string, value: string): void | boolean;
  removeItem?(key: string): void;
}

export interface Stored {
  event: AttemptEvent;
  packId: string;
  synced: boolean;
}

const KEY = "dunialab.events.v1";
/** Where damaged saved data is set aside instead of being thrown away (findings register R2). */
const DAMAGED_KEY = `${KEY}.damaged`;

const KINDS = new Set(["choice", "locate", "explain", "follow-up"]);
const CONTEXTS = new Set(["mission", "review"]);

/** True when a value read back from storage is a well-formed queue entry. */
export function isStoredEvent(x: unknown): x is Stored {
  if (typeof x !== "object" || x === null) return false;
  const item = x as Record<string, unknown>;
  const e = item.event as Record<string, unknown> | null | undefined;
  return (
    typeof item.packId === "string" &&
    typeof item.synced === "boolean" &&
    typeof e === "object" &&
    e !== null &&
    typeof e.eventId === "string" &&
    typeof e.profileId === "string" &&
    typeof e.skillId === "string" &&
    typeof e.taskId === "string" &&
    typeof e.kind === "string" &&
    KINDS.has(e.kind) &&
    typeof e.correct === "boolean" &&
    typeof e.occurredAt === "string" &&
    typeof e.context === "string" &&
    CONTEXTS.has(e.context)
  );
}

/**
 * A cross-tab exclusive lock: the browser's `navigator.locks` (Web Locks API) or a stand-in with the
 * same rules (one holder at a time, in order). Durable learning, Part A (findings register R3, CR22).
 */
export interface LockManagerLike {
  request<T>(name: string, task: () => T | Promise<T>): Promise<T>;
}

export interface QueueOptions {
  /** With a lock, saves from all tabs are serialised; without one, the merge-on-write fallback runs. */
  locks?: LockManagerLike | null;
  /** Called when the saved state changes in the background (a save finished or failed). */
  onChange?: () => void;
}

/** The Web Locks lock that every tab's save of the progress store takes. */
export const QUEUE_LOCK = "dunialab.events.v1";

/** A change to the queue, applied to a list of stored events (pure: it runs again on a fresh list). */
type Change = (items: Stored[]) => Stored[];

export class EventQueue {
  /**
   * The whole queue, kept in memory while the phone's storage refuses writes (findings register
   * R1). While set, it is the truth for this session; every later write tries storage again.
   * Used only without a lock (the fallback path).
   */
  private unsaved: Stored[] | null = null;
  /** Ids changed while saving was failing: the recovery write merges them in (findings register CR20). */
  private pendingTouched = new Set<string>();
  private damaged = 0;
  /** With a lock: changes shown on screen but not yet saved, in order. */
  private pending: Change[] = [];
  /** With a lock: the last save failed (storage full or blocked, or the lock was refused). */
  private saveFailed = false;
  private flushing: Promise<void> = Promise.resolve();

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly options: QueueOptions = {},
  ) {}

  /** True when progress exists only in memory because the last save to the phone failed. */
  get notSaved(): boolean {
    return this.unsaved !== null || this.saveFailed;
  }

  /** Resolves when every change made so far has been saved, or has failed to save. */
  settled(): Promise<void> {
    return this.flushing;
  }

  /**
   * With a lock (Part A): show the change at once, then save it inside the cross-tab lock. Inside the
   * lock the stored list is read fresh and every pending change is applied to it, so no other tab can
   * save in between (R3, CR22) and nothing saved by another tab is overwritten (CR20). A failed save
   * keeps the changes pending, so the next one retries them; the screen says "not saved" (R1).
   */
  private change(apply: Change): void {
    this.pending.push(apply);
    this.flushing = this.flushing.then(() => this.flush());
  }

  private async flush(): Promise<void> {
    const locks = this.options.locks;
    if (!locks || this.pending.length === 0) return;
    const batch = this.pending.slice();
    try {
      await locks.request(QUEUE_LOCK, () => {
        const next = batch.reduce<Stored[]>((items, apply) => apply(items), this.peekStored());
        let saved: boolean;
        try {
          saved = this.storage.setItem(KEY, JSON.stringify(next)) !== false;
        } catch {
          saved = false;
        }
        if (!saved) throw new Error("the phone did not save the progress");
      });
      this.pending.splice(0, batch.length);
      this.saveFailed = false;
    } catch {
      this.saveFailed = true; // the changes stay pending and on screen
    }
    this.options.onChange?.();
  }

  /** The queue as the screen should show it: what is stored, plus changes not yet saved. */
  private view(): Stored[] {
    const stored = this.read();
    return this.options.locks ? this.pending.reduce<Stored[]>((items, apply) => apply(items), stored) : stored;
  }

  /** How many damaged entries were found in saved data and set aside (not deleted). */
  get recoveredDamaged(): number {
    return this.damaged;
  }

  private read(): Stored[] {
    if (this.unsaved) return this.unsaved.slice();
    let raw: string | null;
    try {
      raw = this.storage.getItem(KEY);
    } catch {
      return [];
    }
    if (raw === null) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.setAside(raw, 1);
      return [];
    }
    if (!Array.isArray(parsed)) {
      this.setAside(raw, 1);
      return [];
    }
    const valid = parsed.filter(isStoredEvent);
    if (valid.length !== parsed.length) {
      this.setAside(raw, parsed.length - valid.length);
      this.write(valid);
    }
    return valid;
  }

  /** Keep a copy of damaged data under another key, so it can be looked at instead of being lost. */
  private setAside(raw: string, entries: number) {
    this.damaged += entries;
    try {
      this.storage.setItem(DAMAGED_KEY, raw);
    } catch {
      /* best effort: the app must keep working even if this copy cannot be kept */
    }
    try {
      this.storage.setItem(KEY, "[]");
    } catch {
      /* the next successful write replaces it anyway */
    }
  }

  /**
   * Save the queue. With `touched` (the ids this operation changed), first re-read what is stored
   * and merge (findings register R3): another tab (or the app open twice) may have saved since we
   * read. Their events are kept, "synced" marks are combined, and our version wins only for the
   * events we touched. This is the FALLBACK, for browsers without Web Locks: the instant between this
   * re-read and the save remains a window there. With a lock, `change`/`flush` above close it (Part A).
   */
  private write(items: Stored[], touched?: ReadonlySet<string>) {
    // Every write that changes events merges with what is stored, including the first write after
    // saving failed: another tab may have saved since, and those events must survive (CR20).
    const changed = new Set([...this.pendingTouched, ...(touched ?? [])]);
    const toSave = touched ? mergeQueues(this.peekStored(), items, changed) : items;
    let saved: boolean;
    try {
      saved = this.storage.setItem(KEY, JSON.stringify(toSave)) !== false;
    } catch {
      saved = false;
    }
    // Storage full or blocked: keep everything in memory for this session and say so, rather
    // than letting the child's progress disappear (findings register R1).
    this.unsaved = saved ? null : toSave;
    this.pendingTouched = saved ? new Set() : changed;
  }

  /** What is in storage right now, valid entries only, without side effects. */
  private peekStored(): Stored[] {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed.filter(isStoredEvent) : [];
    } catch {
      return [];
    }
  }

  add(packId: string, events: AttemptEvent[]) {
    if (this.options.locks) return this.change((items) => withAdded(items, packId, events, false));
    const items = this.read();
    const known = new Set(items.map((i) => i.event.eventId));
    const added = new Set<string>();
    for (const event of events) {
      if (known.has(event.eventId) || added.has(event.eventId)) continue;
      items.push({ event, packId, synced: false });
      added.add(event.eventId);
    }
    this.write(items, added);
  }

  /**
   * Keep events that the server already has (recovered on a new phone, durable learning Part B), as
   * synced. An event already here is marked synced, never added twice.
   */
  addSynced(packId: string, events: AttemptEvent[]) {
    if (events.length === 0) return;
    if (this.options.locks) return this.change((items) => withSynced(items, packId, events));
    const next = withSynced(this.read(), packId, events);
    this.write(next, new Set(events.map((e) => e.eventId)));
  }

  /** All events of one learner for a pack (synced or not): used to show progress offline. */
  all(packId: string, profileId: string): AttemptEvent[] {
    return this.view()
      .filter((i) => i.packId === packId && i.event.profileId === profileId)
      .map((i) => i.event);
  }

  /** Events of one learner still waiting to sync. Never another child's. */
  unsynced(packId: string, profileId: string): AttemptEvent[] {
    return this.view()
      .filter((i) => i.packId === packId && !i.synced && i.event.profileId === profileId)
      .map((i) => i.event);
  }

  /** How many answers are not on the server yet, in every pack: one learner's, or everyone's. */
  waiting(profileId?: string): number {
    return this.view().filter((i) => !i.synced && (profileId === undefined || i.event.profileId === profileId)).length;
  }

  markSynced(eventIds: string[]) {
    const ids = new Set(eventIds);
    if (this.options.locks) return this.change((items) => items.map((i) => (ids.has(i.event.eventId) ? { ...i, synced: true } : i)));
    this.write(
      this.read().map((i) => (ids.has(i.event.eventId) ? { ...i, synced: true } : i)),
      ids,
    );
  }

  /** Removes every answer of one learner from this phone, and any set-aside copy that may hold them (decision D1). */
  removeLearner(profileId: string) {
    const without: Change = (items) => items.filter((i) => i.event.profileId !== profileId);
    if (this.options.locks) this.change(without);
    else this.write(without(this.read()));
    try {
      this.storage.removeItem?.(DAMAGED_KEY);
    } catch {
      /* blocked storage: nothing was kept there either */
    }
  }

  /**
   * Give unsynced guest events (recorded under `guestId`) to a child profile.
   * Events that already belong to a child are never touched.
   * @returns how many events were adopted.
   */
  adoptGuestEvents(guestId: string, profileId: string): number {
    if (this.options.locks) {
      const count = this.view().filter((i) => !i.synced && i.event.profileId === guestId).length;
      this.change((items) => items.map((i) => (i.synced || i.event.profileId !== guestId ? i : { ...i, event: { ...i.event, profileId } })));
      return count;
    }
    const adopted = new Set<string>();
    this.write(
      this.read().map((i) => {
        if (i.synced || i.event.profileId !== guestId) return i;
        adopted.add(i.event.eventId);
        return { ...i, event: { ...i.event, profileId } };
      }),
      adopted,
    );
    return adopted.size;
  }
}

/** The list with `events` added, skipping ids it already holds (an event is stored once). */
function withAdded(items: Stored[], packId: string, events: readonly AttemptEvent[], synced: boolean): Stored[] {
  const known = new Set(items.map((i) => i.event.eventId));
  const next = items.slice();
  for (const event of events) {
    if (known.has(event.eventId)) continue;
    known.add(event.eventId);
    next.push({ event, packId, synced });
  }
  return next;
}

/** The list with `events` present and marked synced: known ids are marked, unknown ones added. */
function withSynced(items: Stored[], packId: string, events: readonly AttemptEvent[]): Stored[] {
  const ids = new Set(events.map((e) => e.eventId));
  const marked = items.map((i) => (ids.has(i.event.eventId) && !i.synced ? { ...i, synced: true } : i));
  return withAdded(marked, packId, events, true);
}

/**
 * Combine what is stored (`theirs`) with this tab's view (`ours`). Every event from either side is
 * kept, in stored order, then new ones. For an event both sides have, `ours` wins only if this
 * operation touched it; otherwise theirs is kept, with "synced" true if either side says so.
 */
export function mergeQueues(theirs: readonly Stored[], ours: readonly Stored[], touched: ReadonlySet<string>): Stored[] {
  const byId = new Map(theirs.map((t) => [t.event.eventId, t] as const));
  const appended: Stored[] = [];
  for (const o of ours) {
    const t = byId.get(o.event.eventId);
    if (!t) appended.push(o);
    else if (touched.has(o.event.eventId)) byId.set(o.event.eventId, o);
    else if (o.synced && !t.synced) byId.set(o.event.eventId, { ...t, synced: true });
  }
  return [...byId.values(), ...appended];
}

/**
 * Wrap storage so it never throws. Browsers throw on access when storage is blocked
 * (private mode, site data disabled) and on writes when the quota is full. A failed read
 * returns null and a failed write is skipped; the app keeps running on in-memory state.
 */
export function safeStorage(inner: KeyValueStorage): Required<KeyValueStorage> {
  return {
    getItem: (k) => {
      try {
        return inner.getItem(k);
      } catch {
        return null;
      }
    },
    setItem: (k, v) => {
      try {
        return inner.setItem(k, v) !== false;
      } catch {
        return false; // blocked or full: the write did not happen, and callers that care can tell
      }
    },
    removeItem: (k) => {
      try {
        inner.removeItem?.(k);
      } catch {
        /* blocked: skip */
      }
    },
  };
}

/**
 * The phone's storage, or a memory stand-in when the browser gives none (site data blocked).
 * The stand-in keeps data for this page only, so its writes report `false`: the queue then knows
 * progress is NOT saved on the phone and the app says so (findings register CR21).
 */
export function browserStorage(open: () => KeyValueStorage = () => window.localStorage): Required<KeyValueStorage> {
  try {
    return safeStorage(open());
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => {
        mem.set(k, v);
        return false; // kept in memory only: not durable
      },
      removeItem: (k) => void mem.delete(k),
    };
  }
}

/**
 * The browser's cross-tab lock (Web Locks API), or null where it does not exist (older browsers):
 * the queue then falls back to merging on every write (durable learning, Part A).
 */
export function browserLocks(): LockManagerLike | null {
  try {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks;
    if (!locks || typeof locks.request !== "function") return null;
    return { request: (name, task) => locks.request(name, { mode: "exclusive" }, async () => task()) };
  } catch {
    return null;
  }
}

