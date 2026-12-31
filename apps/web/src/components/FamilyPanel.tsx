/**
 * Parent area: account, consent, children, sync, the weekly report and deleting data.
 * Consent comes before any child profile (enforced by the API too).
 */
import { useEffect, useRef, useState } from "react";
import type { ContentPack, Locale } from "@dunialab/content";
import type { DuniaApi, Profile, Report } from "../lib/api.js";
import { problemText } from "../lib/account.js";
import { AccountSettings } from "./AccountSettings.js";
import { AddChild, POLICY_VERSION } from "./AddChild.js";
import { DeleteData, ErasePhone } from "./DeleteData.js";
import { SignInForm } from "./SignInForm.js";
import type { Family } from "../lib/family.js";
import type { EventQueue } from "../lib/queue.js";
import { syncInBatches } from "../lib/sync.js";
import { recoverProgress } from "../lib/recover.js";

/** Bringing a child's synced progress onto this phone (durable learning Part B). */
type Recovery = { child: string; kind: "running" } | { child: string; kind: "done"; added: number } | { child: string; kind: "failed" };

interface Props {
  api: DuniaApi;
  queue: EventQueue;
  pack: ContentPack;
  locale: Locale;
  token: string | null;
  setToken: (t: string | null) => void;
  /** Clears the session in App (token, profile, new guest id). */
  onSignOut: () => void;
  /** The phone's progress changed outside a mission (recovered from the server): redraw. */
  onProgressChanged: () => void;
  /** The children as this phone knows them. */
  family: Family;
  /** Current session's guest id: answers given before a child was chosen. */
  guestId: string;
  profile: Profile | null;
  /** The child whose pictures are being asked for. */
  asking: string | null;
  /** Choosing a child asks for their pictures; null means nobody is chosen. */
  onAsk: (childId: string | null) => void;
  /** The server's list of children arrived or changed. */
  onChildren: (list: Profile[]) => void;
  onChildAdded: (child: Profile, pictures: string[]) => void;
  /** Remove one learner's answers from this phone. */
  onRemoveLearner: (id: string) => void;
  onErasePhone: () => void;
}

/**
 * The children list is loading, failed, or loaded (possibly empty). Each looks different: a parent
 * whose list has not arrived must never be offered "Add child" (findings register CR33, E4).
 */
type ChildList = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; profiles: Profile[] };

export function FamilyPanel({ api, queue, pack, locale, token, setToken, onSignOut, onProgressChanged, family, guestId, profile, asking, onAsk, onChildren, onChildAdded, onRemoveLearner, onErasePhone }: Props) {
  const [adding, setAdding] = useState(false);
  /** The policy the parent agreed to; null while unknown (loading, or it could not be checked). */
  const [consent, setConsent] = useState<{ givenAt: string | null } | null>(null);
  const [children, setChildren] = useState<ChildList>({ kind: "loading" });
  const [reloadChildren, setReloadChildren] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  /** A report and the child and pack it belongs to (findings register CR34). */
  const [report, setReport] = useState<{ scope: string; data: Report } | null>(null);
  const scope = profile ? `${profile.id}|${pack.id}` : null;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const profiles = children.kind === "ready" ? children.profiles : [];
  const [recovery, setRecovery] = useState<Recovery | null>(null);

  const loadConsent = async () => setConsent(await api.currentConsent());

  /** Fetch the child's synced progress; a late answer for a child no longer selected is ignored. */
  const recover = (child: Profile) => {
    setRecovery({ child: child.id, kind: "running" });
    void recoverProgress(queue, api, pack.id, child.id).then((r) => {
      if (scopeRef.current !== `${child.id}|${pack.id}`) return;
      setRecovery(r.error ? { child: child.id, kind: "failed" } : { child: child.id, kind: "done", added: r.added });
      onProgressChanged();
    });
  };

  const run = async (fn: () => Promise<void>) => {
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(problemText(e, "other", locale));
    }
  };

  useEffect(() => {
    if (!token) return;
    let current = true;
    setChildren({ kind: "loading" });
    api.profiles().then(
      (list) => {
        if (!current) return;
        setChildren({ kind: "ready", profiles: list });
        onChildren(list);
      },
      (e: unknown) => current && setChildren({ kind: "failed", message: problemText(e, "other", locale) }),
    );
    void loadConsent().catch(() => {});
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, reloadChildren]);

  // A child was opened: bring what the server has of theirs onto this phone.
  useEffect(() => {
    if (token && profile) recover(profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, pack.id]);

  const leave = () => {
    // Shared device: nothing from this parent may carry over to the next one.
    setChildren({ kind: "loading" });
    setAdding(false);
    setConsent(null);
    setReport(null);
    setMsg(null);
    onSignOut();
  };

  if (!token) {
    return (
      <section className="panel" data-parent-area>
        <h3>{locale === "sw" ? "Eneo la mzazi" : "Parent area"}</h3>
        <p className="muted">{locale === "sw" ? "Ingia ili kuhifadhi maendeleo na kuona ripoti ya wiki." : "Sign in to back up progress and see the weekly report."}</p>
        <SignInForm api={api} locale={locale} onSignedIn={setToken} />
        <ErasePhone locale={locale} waiting={queue.waiting()} onErase={onErasePhone} />
      </section>
    );
  }

  const showList = (list: Profile[]) => {
    setChildren({ kind: "ready", profiles: list });
    onChildren(list);
  };
  const added = (child: Profile, pictures: string[]) => {
    showList([...profiles, child]);
    setAdding(false);
    setConsent(null);
    onChildAdded(child, pictures);
    void loadConsent().catch(() => {}); // adding a child includes agreeing
  };
  const unowned = profiles.length > 1 ? queue.waiting(guestId) : 0;

  return (
    <section className="panel" data-parent-area>
      <h3>{locale === "sw" ? "Eneo la mzazi" : "Parent area"}</h3>

      {consent && consent.givenAt === null && profiles.length > 0 && (
        <div className="stack">
          <p className="banner info">
            {locale === "sw"
              ? "Ahadi yetu kuhusu data ya mtoto wako imebadilika. Tunahifadhi jina la utani, darasa na matokeo ya kujifunza tu."
              : "Our promise about your child's data has changed. We store only a nickname, a grade and learning results."}
          </p>
          <button onClick={() => void run(async () => { await api.consent(POLICY_VERSION); await loadConsent(); })}>
            {locale === "sw" ? "Mimi ni mzazi/mlezi, na nakubali" : "I am the parent/guardian, and I agree"}
          </button>
        </div>
      )}
      {family.deletedElsewhere.map((gone) => (
        <div key={gone.id} className="stack">
          <p className="banner info" role="status">{locale === "sw" ? `${gone.nickname} alifutwa kwenye akaunti kutoka simu nyingine.` : `${gone.nickname} was deleted from the account on another phone.`}</p>
          <button onClick={() => onRemoveLearner(gone.id)}>{locale === "sw" ? `Futa majibu ya ${gone.nickname} kwenye simu hii` : `Delete ${gone.nickname}'s answers from this phone`}</button>
        </div>
      ))}

      {children.kind === "loading" && (
        <p className="muted" role="status">{locale === "sw" ? "Inapakia watoto..." : "Loading children..."}</p>
      )}
      {children.kind === "failed" && (
        <div className="stack">
          <p className="banner try" role="alert">
            {locale === "sw" ? "Hatukuweza kupakia watoto wako." : "We could not load your children."} {children.message}
          </p>
          <button onClick={() => setReloadChildren((n) => n + 1)}>{locale === "sw" ? "Jaribu tena" : "Try again"}</button>
        </div>
      )}

      {children.kind === "ready" && profiles.length === 0 && <AddChild api={api} locale={locale} grade={pack.grade} onAdded={added} />}

      {unowned > 0 && (
        <div className="stack">
          <p className="banner info">
            {locale === "sw" ? `Majibu ${unowned} yalitolewa kabla ya kuchagua mtoto. Ni ya nani?` : `${unowned} answer${unowned === 1 ? " was" : "s were"} given before a child was chosen. Whose are they?`}
          </p>
          <div className="row">
            {profiles.map((p) => (
              <button key={p.id} onClick={() => { queue.adoptGuestEvents(guestId, p.id); onProgressChanged(); }}>{locale === "sw" ? `Ya ${p.nickname}` : `${p.nickname}'s`}</button>
            ))}
            <button className="link" onClick={() => onRemoveLearner(guestId)}>{locale === "sw" ? "Si ya yeyote: futa" : "Nobody's: remove them"}</button>
          </div>
        </div>
      )}

      {profiles.length > 0 && (
        <div className="stack">
          <select aria-label={locale === "sw" ? "Mtoto" : "Child"} value={asking ?? profile?.id ?? ""} onChange={(e) => onAsk(e.target.value || null)}>
            <option value="">{locale === "sw" ? "Chagua mtoto" : "Choose child"}</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.nickname} (Grade {p.grade})</option>)}
          </select>
          {profile && (
            <div className="row">
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    // In batches the server accepts; a failure part-way keeps what was sent (findings register R4).
                    const r = await syncInBatches(queue, api, pack.id, profile.id);
                    if (r.error && r.sent === 0) throw r.error;
                    const done = `${locale === "sw" ? "Imesawazishwa" : "Synced"}: ${r.accepted} new, ${r.duplicates} already saved`;
                    const left =
                      r.remaining > 0
                        ? locale === "sw"
                          ? `. ${r.remaining} bado zinasubiri; jaribu tena muunganisho ukirudi.`
                          : `. ${r.remaining} still waiting; try again when the connection is back.`
                        : "";
                    setMsg(done + left);
                  })
                }
              >
                {locale === "sw" ? "Sawazisha" : "Sync now"} ({queue.unsynced(pack.id, profile.id).length})
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    const asked = scope;
                    const data = await api.report(profile.id, pack.id, locale);
                    // A late answer for a child or pack no longer selected is dropped (CR34).
                    if (asked !== null && asked === scopeRef.current) setReport({ scope: asked, data });
                  })
                }
              >
                {locale === "sw" ? "Ripoti ya wiki" : "Weekly report"}
              </button>
            </div>
          )}
          {adding ? (
            <AddChild api={api} locale={locale} grade={pack.grade} onAdded={added} onCancel={() => setAdding(false)} />
          ) : (
            <button className="link" onClick={() => setAdding(true)}>{locale === "sw" ? "Ongeza mtoto mwingine" : "Add another child"}</button>
          )}
        </div>
      )}

      {report && report.scope === scope && (
        <div className="report">
          <h4>{report.data.profile.nickname}: {report.data.fromDay} → {report.data.toDay}</h4>
          <p>
            {locale === "sw" ? "Ujuzi uliofahamika wiki hii" : "Skills mastered this week"}: <strong>{report.data.skillsMasteredThisWeek}</strong> ·{" "}
            {locale === "sw" ? "Siku za kujifunza" : "Active days"}: <strong>{report.data.activeDays}</strong>
          </p>
          <ul className="skills">
            {report.data.lines.filter((l) => l.status !== "not-started").map((l) => (
              <li key={l.skillId}>
                <span>{l.label}</span>
                <span className={`status ${l.status}`}>{l.masteredThisWeek ? "★ " : ""}{l.status}{l.needsSupport ? (locale === "sw" ? " · inahitaji msaada" : " · needs support") : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {recovery && profile && recovery.child === profile.id && (
        recovery.kind === "running" ? (
          <p className="muted" role="status">{locale === "sw" ? `Inarudisha maendeleo ya ${profile.nickname}...` : `Bringing back ${profile.nickname}'s progress...`}</p>
        ) : recovery.kind === "failed" ? (
          <div className="stack">
            <p className="banner try" role="alert">
              {locale === "sw"
                ? "Hatukuweza kurudisha maendeleo kutoka simu nyingine (inahitaji mtandao). Maendeleo ya simu hii yako salama."
                : "Could not bring back progress from other phones (this needs a connection). Progress on this phone is safe."}
            </p>
            <button onClick={() => recover(profile)}>{locale === "sw" ? "Jaribu tena" : "Try again"}</button>
          </div>
        ) : recovery.added > 0 ? (
          <p className="banner info" role="status">
            {locale === "sw" ? `Majibu ${recovery.added} yamerudishwa kutoka simu nyingine.` : `${recovery.added} answer${recovery.added === 1 ? "" : "s"} brought back from other phones.`}
          </p>
        ) : null
      )}
      {msg && <p className="banner info">{msg}</p>}
      <AccountSettings api={api} locale={locale} onSignedOutEverywhere={leave}>
        {consent?.givenAt && (
          <p className="muted">
            {locale === "sw" ? "Ulikubali ahadi yetu ya data tarehe" : "You agreed to our data promise on"} {new Date(consent.givenAt).toLocaleDateString(locale === "sw" ? "sw-KE" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}.
          </p>
        )}
        {children.kind === "ready" && (
          <DeleteData
            api={api}
            locale={locale}
            profiles={profiles}
            onChildDeleted={(child) => {
              showList(profiles.filter((p) => p.id !== child.id));
              onRemoveLearner(child.id);
            }}
            onAccountDeleted={() => {
              for (const id of [...profiles.map((p) => p.id), guestId]) onRemoveLearner(id);
              leave();
            }}
          />
        )}
      </AccountSettings>
      <button
        className="link"
        onClick={() => {
          // Ends it on the server too. Without a connection the phone still forgets the sign-in, and it ends by itself.
          void api.logout().catch(() => {});
          leave();
        }}
      >
        {locale === "sw" ? "Toka" : "Sign out"}
      </button>
    </section>
  );
}
