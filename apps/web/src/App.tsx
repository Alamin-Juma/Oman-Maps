import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lineId, type Feature, type Locale } from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";
import { awayFrom, breakDue, breakSuggested, resumeAt, reviewTasks, touched } from "@dunialab/mission";
import { adoptRecords, readDone, readPlace, readPlay, removeRecords, saveDone, savePlace, savePlay } from "./lib/bookmarks.js";
import { BreakCard } from "./components/BreakCard.js";
import { childsToday, nextReviewNote } from "./lib/review.js";
import type { MapMoment } from "./lib/map-camera.js";
import { newlyMastered } from "./lib/mastery-moment.js";
import { KenyaMap } from "./components/KenyaMap.js";
import { MissionPlayer, type Play } from "./components/MissionPlayer.js";
import { ReviewCard } from "./components/ReviewCard.js";
import { Listen } from "./components/Listen.js";
import { HomeChallenges } from "./components/HomeChallenges.js";
import { ProgressPanel } from "./components/ProgressPanel.js";
import { FamilyPanel } from "./components/FamilyPanel.js";
import { CameraCheck } from "./components/CameraCheck.js";
import { DuniaApi, type Profile } from "./lib/api.js";
import { privateChecker } from "./lib/private-check.js";
import { erasePhone, Family, shouldLock } from "./lib/family.js";
import { WhoIsPlaying } from "./components/WhoIsPlaying.js";
import { voice } from "./lib/voice.js";
import { PACK_SELECTION, PACKS, t } from "./lib/packs.js";
import { browserLocks, browserStorage, EventQueue } from "./lib/queue.js";
import { readGuestId, rotateGuestId } from "./lib/guest.js";
import { device3d } from "./lib/device3d.js";
import { has3d, supports3d } from "./three/plan.js";
import { ThreeBoundary } from "./components/ThreeBoundary.js";
import { expiryApplies, SessionScope } from "./lib/session.js";
import { resetTokenIn } from "./lib/account.js";
import { ResetPassword } from "./components/ResetPassword.js";
import { registerOfflineShell } from "./lib/offline.js";
import ATLASES from "virtual:dunialab-atlases";

const Viewer3D = lazy(() => import("./three/Viewer3D.js"));
const RegionAtlas = lazy(() => import("./components/RegionAtlas.js"));

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ??
  // In development the page's own server passes API calls on, so a phone on the same Wi-Fi can sign in too.
  (import.meta.env.DEV ? "" : "http://localhost:3000");
const storage = browserStorage();

export function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [packId, setPackId] = useState(PACKS[0]?.id ?? "");
  const pack = PACKS.find((p) => p.id === packId) ?? PACKS[0];
  /** The mission or quick review being played; null shows the list. */
  const [play, setPlay] = useState<Play | null>(null);
  const [token, setTokenState] = useState<string | null>(() => storage.getItem("dunialab.token"));
  const [profile, setProfile] = useState<Profile | null>(null);
  /** The family's children on this phone, and the one whose pictures are being asked for. */
  const family = useMemo(() => new Family(storage), []);
  const [asking, setAsking] = useState<string | null>(null);
  const [selected, setSelected] = useState<Feature | null>(null);
  const [view3d, setView3d] = useState<{ featureId: string | null } | null>(null);
  /** The map of the country's regions is open. */
  const [regionsOpen, setRegionsOpen] = useState(false);
  const [regionSide, setRegionSide] = useState<HTMLElement | null>(null);
  const [device] = useState(device3d);
  /** The last answer on the map, while a mission is open. */
  const [moment, setMoment] = useState<MapMoment | null>(null);
  /** Skills mastered by the answers of the mission being played: celebrated once, when it is finished. */
  const [mastered, setMastered] = useState<string[]>([]);
  const [version, setVersion] = useState(0);
  const [guestId, setGuestId] = useState(() => readGuestId(storage));
  const [cameraCheck, setCameraCheck] = useState(
    () => new URLSearchParams(window.location.search).get("check") === "camera",
  );
  /** Counts finished resets: each opens a fresh sign-in form. */
  const [passwordResets, setPasswordResets] = useState(0);
  // A reset link was opened. It leaves the address bar at once, so it is not shared or kept in the history.
  const [resetToken, setResetToken] = useState(() => resetTokenIn(window.location.hash));
  useEffect(() => {
    const read = () => {
      const found = resetTokenIn(window.location.hash);
      if (!found) return;
      setResetToken(found);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const tapHandler = useRef<((f: Feature) => void) | null>(null);
  // The offline shell (ADR-0011): once active, the app opens with no connection, and says so.
  const [offlineReady, setOfflineReady] = useState(false);
  useEffect(() => registerOfflineShell(() => setOfflineReady(true)), []);

  // Saves run inside the browser's cross-tab lock (durable learning, Part A); a save that finishes or
  // fails in the background redraws the screen, so "not saved" is always current.
  const queue = useMemo(() => new EventQueue(storage, { locks: browserLocks(), onChange: () => setVersion((v) => v + 1) }), []);
  // One parent's sign-in on this shared phone (findings register S7, S8): ending it drops any
  // answer still in flight, and an expired sign-in signs out cleanly with a message.
  const session = useMemo(() => new SessionScope(), []);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const expireSession = useRef<(failedToken: string | null) => void>(() => {});
  const setToken = (tk: string | null) => {
    setTokenState(tk);
    if (tk) storage.setItem("dunialab.token", tk);
    else storage.removeItem("dunialab.token");
  };
  const api = useMemo(
    () => new DuniaApi(API_URL, () => token, undefined, undefined, (failed) => expireSession.current(failed)),
    [token],
  );
  const onEvents = useCallback(
    (events: AttemptEvent[]) => {
      if (!pack || events.length === 0) return;
      const before = queue.all(pack.id, events[0]!.profileId);
      queue.add(pack.id, events);
      const gained = newlyMastered(before, [...before, ...events], pack.skills.map((s) => s.id));
      if (gained.length > 0) setMastered((m) => [...new Set([...m, ...gained])]);
      setVersion((v) => v + 1);
    },
    [queue, pack],
  );

  // Play time (docs/briefs/break-and-resume.md): touches outside the parent area count for the current child.
  // Read and saved on every touch, so two tabs share one count.
  const player = profile?.id ?? guestId;
  const [resting, setResting] = useState(false);
  useEffect(() => {
    const update = (next: typeof touched) => {
      const before = readPlay(storage, player);
      const after = next(before, Date.now());
      savePlay(storage, player, after);
      if (breakDue(before) !== breakDue(after)) setVersion((v) => v + 1);
    };
    const onTouch = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("[data-parent-area]")) return;
      update(touched);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden" && readPlay(storage, player)) update(awayFrom);
    };
    document.addEventListener("pointerdown", onTouch, true);
    document.addEventListener("keydown", onTouch, true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("pointerdown", onTouch, true);
      document.removeEventListener("keydown", onTouch, true);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [player]);
  const chooseChild = useRef<(child: Profile | null) => void>(() => {});
  // After ten minutes out of sight, someone else may be holding the phone: ask again who is playing.
  useEffect(() => {
    if (!profile) return;
    let hiddenAt: number | null = null;
    const onSight = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (shouldLock(hiddenAt, Date.now())) chooseChild.current(null);
      hiddenAt = null;
    };
    document.addEventListener("visibilitychange", onSight);
    return () => document.removeEventListener("visibilitychange", onSight);
  }, [profile]);
  const isBreakDue = () => breakDue(readPlay(storage, player));
  const onBreak = (choice: "rest" | "continue") => {
    const time = readPlay(storage, player);
    if (time) savePlay(storage, player, breakSuggested(time));
    if (choice === "rest") {
      setPlay(null);
      setMoment(null);
      setMastered([]);
      setResting(true);
    }
    setVersion((v) => v + 1);
  };

  if (!pack) {
    // Truthful empty state: say WHY there are no lessons (findings register S1, E4).
    const waiting = PACK_SELECTION.withheld.length;
    return (
      <main className="empty" role="status">
        {waiting > 0 ? (
          <>
            <p>No approved lessons yet: {waiting} lesson pack{waiting === 1 ? " is" : "s are"} waiting for teacher approval.</p>
            <p lang="sw">Hakuna masomo yaliyoidhinishwa bado: yanasubiri kuidhinishwa na mwalimu.</p>
          </>
        ) : (
          <p>No lesson packs found.</p>
        )}
      </main>
    );
  }
  const activeProfileId = profile?.id ?? guestId;
  const signInScope = session.current;
  const events = queue.all(pack.id, activeProfileId);
  void version;
  const atlas = ATLASES.find((a) => a.country === pack.country);
  // Spaced review (register P1): worked out from the answers every time, never stored as a flag.
  const today = childsToday();
  const due = reviewTasks(pack, events, today);
  const startPlaying = (next: Play) => {
    setView3d(null); // questions on the map need the 2D map
    setRegionsOpen(false);
    setSelected(null);
    setMoment(null);
    setMastered([]);
    setResting(false);
    setPlay(next);
  };

  /** Everything on screen that one child earned or answered closes when the child changes. */
  const showChild = (child: Profile | null) => {
    setAsking(null);
    if (child?.id !== profile?.id) {
      setMoment(null);
      setMastered([]);
      setResting(false);
      // A review's questions were chosen for one child. An open mission starts again for the next child, whose
      // place is their own; with nobody chosen it closes, and the unfinished one is offered again later.
      if (play?.kind === "review" || child === null) setPlay(null);
    }
    setProfile(child);
    setVersion((v) => v + 1);
  };
  chooseChild.current = showChild; // for answers that arrive later: always the screen as it is now
  const adoptGuest = (childId: string) => {
    queue.adoptGuestEvents(guestId, childId);
    adoptRecords(storage, guestId, childId);
    setVersion((v) => v + 1);
  };
  const openChild = session.guard((child: Profile) => {
    // Answers given before a name was chosen are this child's only when there is nobody else they could belong to.
    if (family.children.length === 1) {
      const begun = queue.waiting(guestId) > 0;
      adoptGuest(child.id);
      // The open mission is this child's now: it closes, and the list offers to carry on from the same question.
      if (begun) setPlay(null);
    }
    chooseChild.current(child);
  });
  const removeLearner = (id: string) => {
    queue.removeLearner(id);
    removeRecords(storage, id);
    family.forget(id);
    if (profileRef.current?.id === id) chooseChild.current(null);
    setVersion((v) => v + 1);
  };

  const endSession = () => {
    session.end();
    family.clear();
    setAsking(null);
    setToken(null);
    setProfile(null);
    setPlay(null);
    setMoment(null);
    setMastered([]);
    setGuestId(rotateGuestId(storage));
  };
  const signOut = () => {
    endSession();
    setSessionNotice(null);
  };
  expireSession.current = (failedToken) => {
    // Only the sign-in the failed request used (findings register CR10). Several requests can fail
    // together: after the first, the token is gone and the rest do nothing.
    if (!expiryApplies(failedToken, tokenRef.current)) return;
    tokenRef.current = null;
    endSession();
    setSessionNotice(
      locale === "sw"
        ? "Muda wa kuingia umekwisha. Tafadhali ingia tena. Maendeleo ya mtoto kwenye simu hii yako salama."
        : "Your sign-in has ended. Please sign in again. Progress on this phone is safe.",
    );
  };

  const onTap = (f: Feature) => {
    if (tapHandler.current) tapHandler.current(f);
    else setSelected(f);
  };

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo">🌍</span> DuniaLab <span className="tier">Tier C · 2D</span>
          {offlineReady && (
            <span className="tier offline-ready" title={locale === "sw" ? "Programu itafunguka bila mtandao" : "The app will open without a connection"}>
              {locale === "sw" ? "✓ Tayari bila mtandao" : "✓ Ready offline"}
            </span>
          )}
        </div>
        <div className="row">
          {PACKS.length > 1 && (
            <select aria-label={locale === "sw" ? "Kifurushi cha masomo" : "Lesson pack"} value={pack.id} onChange={(e) => { setPackId(e.target.value); setPlay(null); setMoment(null); setMastered([]); setSelected(null); setView3d(null); setRegionsOpen(false); }}>
              {PACKS.map((p) => <option key={p.id} value={p.id}>{t(p.title, locale)} · Grade {p.grade}</option>)}
            </select>
          )}
          <button className="chip" onClick={() => setLocale(locale === "en" ? "sw" : "en")} aria-label="language">
            {locale === "en" ? "Kiswahili" : "English"}
          </button>
          {supports3d(device) && !play && <button className="chip" onClick={() => { setRegionsOpen(false); setView3d({ featureId: null }); }}>3D</button>}
          {atlas && !play && <button className={regionsOpen ? "chip on" : "chip"} aria-pressed={regionsOpen} onClick={() => { setView3d(null); setSelected(null); setRegionsOpen(!regionsOpen); }}>{t(atlas.title, locale)}</button>}
          <button
            className={cameraCheck ? "chip on" : "chip"}
            onClick={() => setCameraCheck((v) => !v)}
            aria-label={locale === "sw" ? "Ukaguzi wa kamera" : "Camera check"}
          >
            📷
          </button>
        </div>
      </header>

      {pack.review.status !== "approved" && (
        <p className="draft">Draft content: not yet teacher-approved. For development and pilot preparation only.</p>
      )}
      {queue.notSaved && (
        // Findings register R1: never let progress disappear silently.
        <p className="draft" role="alert">
          {locale === "sw"
            ? "Maendeleo hayajahifadhiwa kwenye simu hii (hifadhi imejaa au imezuiwa). Yatabaki hadi ufunge ukurasa huu: sawazisha sasa au futa nafasi."
            : "Progress is not saved on this phone (storage is full or blocked). It is kept until you close this page: sync now, or free some space."}
        </p>
      )}
      {queue.recoveredDamaged > 0 && (
        // Findings register R2: damaged saved data was set aside, not silently dropped.
        <p className="draft" role="status">
          {locale === "sw"
            ? `Sehemu ${queue.recoveredDamaged} ya maendeleo yaliyohifadhiwa iliharibika na imewekwa kando. Mengine yako salama.`
            : `${queue.recoveredDamaged} damaged saved item${queue.recoveredDamaged === 1 ? " was" : "s were"} set aside. The rest of the progress is safe.`}
        </p>
      )}

      <main className="layout">
        <div className="map-wrap">
          {regionsOpen && atlas ? <ThreeBoundary key={atlas.country} locale={locale} message={locale === "sw" ? "Ramani hii haikufunguka. Jaribu tena ukiwa na mtandao." : "This map did not open. Try again when you have a connection."} onClose={() => setRegionsOpen(false)}>
            <Suspense fallback={<section className="panel"><p role="status">{locale === "sw" ? "Inafungua ramani..." : "Opening the map..."}</p></section>}>
              <RegionAtlas key={activeProfileId} load={atlas.load} locale={locale} learnerId={activeProfileId} storage={storage} side={regionSide} onClose={() => setRegionsOpen(false)} />
            </Suspense>
          </ThreeBoundary> : view3d ? <ThreeBoundary key={`${pack.id}:${view3d.featureId ?? "all"}`} locale={locale} onClose={() => setView3d(null)}>
            <Suspense fallback={<section className="panel"><p role="status">{locale === "sw" ? "Inapakia 3D..." : "Loading 3D..."}</p>
              <button onClick={() => setView3d(null)}>{locale === "sw" ? "Rudi kwenye ramani" : "Back to map"}</button></section>}>
              <Viewer3D pack={pack} featureId={view3d.featureId} locale={locale} storage={storage} onClose={() => setView3d(null)}
                onSelect={(featureId) => setView3d({ featureId })} />
            </Suspense>
          </ThreeBoundary> : <>
          <KenyaMap pack={pack} locale={locale} moment={moment} selectedId={play ? null : (selected?.id ?? null)} onFeatureTap={onTap} />
          {selected && !play && (
            <div className="fact">
              <strong>{t(selected.name, locale)}</strong>
              {selected.facts.map((f, i) => <p key={i}>{t(f, locale)}</p>)}
              <Listen key={`${selected.id}.${locale}`} src={voice(pack.id, lineId.place(selected.id), locale)} locale={locale} />
              {supports3d(device) && has3d(selected) && <button onClick={() => setView3d({ featureId: selected.id })}>
                {locale === "sw" ? "Tazama katika 3D" : "See in 3D"}
              </button>}
              <button className="link" onClick={() => setSelected(null)}>×</button>
            </div>
          )}
          </>}
        </div>

        {/* A region's own page takes the place of the lessons, which wait behind it. */}
        {regionsOpen && <aside className="region-side" ref={setRegionSide} />}
        <aside className="side" hidden={regionsOpen}>
          {family.children.length > 0 && (asking !== null || (!profile && !play)) ? (
            <WhoIsPlaying family={family} api={api} locale={locale} asking={asking} onAsk={setAsking} onOpened={openChild} />
          ) : profile && !play && (
            <p className="now-playing">
              <span>{locale === "sw" ? "Anacheza" : "Playing"}: <strong>{profile.nickname}</strong></span>
              <button className="link" onClick={() => showChild(null)}>{locale === "sw" ? "Badilisha mtoto" : "Switch child"}</button>
            </p>
          )}
          {cameraCheck && <CameraCheck locale={locale} onClose={() => setCameraCheck(false)} />}
          {play ? (
            <MissionPlayer
              key={`${pack.id}:${play.kind === "mission" ? play.missionId : "review"}:${activeProfileId}`}
              pack={pack}
              play={play}
              profileId={activeProfileId}
              locale={locale}
              {...(token ? { checker: privateChecker(api.checkerFor(pack.id), () => [...family.children, profile].flatMap((c) => c?.nickname ?? [])) } : {})}
              isSignInCurrent={() => session.current === signInScope}
              onPlace={(bookmark) => savePlace(storage, activeProfileId, pack.id, bookmark)}
              isBreakDue={isBreakDue}
              onBreak={onBreak}
              onEvents={onEvents}
              onExit={() => { setPlay(null); setMoment(null); setMastered([]); }}
              registerTapHandler={(fn) => (tapHandler.current = fn)}
              showOnMap={setMoment}
              showWholeMap={() => setMoment((m) => (m?.glide ? { ...m, glide: false } : m))}
              mastered={mastered}
              doneNote={play.kind === "review" ? nextReviewNote(pack, events, today, locale) : null}
            />
          ) : (<>
            {resting ? (
              <section className="panel break-card" role="status">
                <p>{locale === "sw" ? "Pumzika vizuri! Rudi ukiwa tayari." : "Enjoy your rest! Come back when you are ready."}</p>
              </section>
            ) : isBreakDue() && <BreakCard locale={locale} onRest={() => onBreak("rest")} onContinue={() => onBreak("continue")} />}
            <ReviewCard due={due.length} locale={locale} onStart={() => startPlaying({ kind: "review", tasks: due })} />
            <section className="panel">
              <h2>{locale === "sw" ? "Misheni" : "Missions"}</h2>
              <p className="muted">{locale === "sw" ? "Gusa ramani kuchunguza, au chagua misheni." : "Tap the map to explore, or pick a mission."}</p>
              {pack.subStrands.filter((s) => s.inMvp).map((ss) => (
                <div key={ss.id} className="substrand">
                  <h4>{ss.code} {t(ss.title, locale)}</h4>
                  {pack.missions.filter((m) => m.subStrandId === ss.id).map((m) => {
                    const place = readPlace(storage, activeProfileId, pack.id, m.id);
                    const at = place && resumeAt(m, place, events);
                    const again = () => startPlaying({ kind: "mission", missionId: m.id });
                    if (!at) {
                      return (
                        <button key={m.id} className="mission" onClick={again}>
                          <span>{t(m.title, locale)}</span>
                          <span className="muted">{m.minutes} min</span>
                        </button>
                      );
                    }
                    const n = at.index + 1;
                    return (
                      <div key={m.id} className="unfinished">
                        <button className="mission" onClick={() => startPlaying({ kind: "mission", missionId: m.id, carryOn: { at, eventIds: place.eventIds } })}>
                          <span>{t(m.title, locale)}</span>
                          <span className="carry-on">{locale === "sw" ? `Endelea: swali la ${n} kati ya ${m.tasks.length}` : `Carry on: question ${n} of ${m.tasks.length}`}</span>
                        </button>
                        <button className="link" onClick={again} aria-label={`${locale === "sw" ? "Anza tena" : "Start again"}: ${t(m.title, locale)}`}>
                          {locale === "sw" ? "Anza tena" : "Start again"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </section>
            <HomeChallenges
              key={`${pack.id}:${activeProfileId}`}
              pack={pack}
              locale={locale}
              done={readDone(storage, activeProfileId, pack.id)}
              onDone={(id) => {
                saveDone(storage, activeProfileId, pack.id, id);
                setVersion((v) => v + 1);
              }}
            />
          </>)}
          <ProgressPanel pack={pack} events={events} locale={locale} />
          {sessionNotice && <p className="banner try" role="alert">{sessionNotice}</p>}
          {resetToken && (
            <ResetPassword key={resetToken} api={api} token={resetToken} locale={locale} onChanged={() => { if (token) signOut(); else setPasswordResets((n) => n + 1); }} onClose={() => setResetToken(null)} />
          )}
          <FamilyPanel
            key={`${session.current}:${passwordResets}`}
            api={api}
            queue={queue}
            pack={pack}
            locale={locale}
            token={token}
            setToken={session.guard((tk: string | null) => { setSessionNotice(null); setToken(tk); })}
            onSignOut={signOut}
            onProgressChanged={() => setVersion((v) => v + 1)}
            family={family}
            guestId={guestId}
            profile={profile}
            asking={asking}
            onAsk={(id) => (id === null ? showChild(null) : setAsking(id === profile?.id ? null : id))}
            onChildren={session.guard((list: Profile[]) => {
              family.update(list);
              const now = list.find((p) => p.id === profileRef.current?.id);
              if (profileRef.current && !now) chooseChild.current(null);
              setVersion((v) => v + 1);
            })}
            onChildAdded={session.guard((child: Profile, pictures: string[]) => void family.remember(child.id, pictures).then(() => openChild(child)))}
            onAdoptGuest={adoptGuest}
            onRemoveLearner={removeLearner}
            onErasePhone={() => {
              void queue.settled().then(() => {
                erasePhone(window.localStorage);
                window.location.reload();
              });
            }}
          />
        </aside>
      </main>
    </div>
  );
}
