/** The teacher's side: make a class, give out its code, read the table (docs/briefs/teacher-classes.md). */
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ContentPack, Locale } from "@dunialab/content";
import { localDay } from "@dunialab/mastery";
import { problemText } from "../lib/account.js";
import { ApiError, type ClassTable, type DuniaApi, type SchoolClass } from "../lib/api.js";
import { t } from "../lib/packs.js";
import { ClassTableView, dayText } from "./ClassTable.js";
import { PasswordField } from "./PasswordField.js";

export type ClassList = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; classes: SchoolClass[] };
type TableState = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; table: ClassTable };

/** The day it is, or was, on this device. */
const dayHere = (at: Date) => localDay(at.toISOString(), -at.getTimezoneOffset());
const gone = (e: unknown) => e instanceof ApiError && e.status === 404;

export function TeacherClasses({ api, locale, pack, list, onReload }: { api: DuniaApi; locale: Locale; pack: ContentPack; list: ClassList; onReload: () => Promise<void> }) {
  const sw = locale === "sw";
  const [school, setSchool] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await api.createClass(school, name, pack.grade);
      setName("");
      await onReload();
    } catch (err) {
      setProblem(problemText(err, "new-class", locale));
    }
    setBusy(false);
  };

  return (
    <details className="account">
      <summary>{sw ? "Kwa walimu" : "For teachers"}</summary>
      <div className="stack">
        {list.kind === "loading" && <p className="muted" role="status">{sw ? "Inapakia madarasa..." : "Loading your classes..."}</p>}
        {list.kind === "failed" && (
          <>
            <p className="banner try" role="alert">{sw ? "Hatukuweza kupakia madarasa yako." : "We could not load your classes."} {list.message}</p>
            <button onClick={() => void onReload()}>{sw ? "Jaribu tena" : "Try again"}</button>
          </>
        )}
        {list.kind === "ready" && (
          <>
            {list.classes.map((c) => <OneClass key={c.id} api={api} locale={locale} pack={pack} cls={c} open={open === c.id} onOpen={() => setOpen(open === c.id ? null : c.id)} onReload={onReload} />)}
            <form className="stack" onSubmit={(e) => void create(e)} noValidate>
              <h4>{sw ? "Unda darasa" : "Make a class"}</h4>
              <p className="muted">{sw ? "Wazazi wataona majina haya kabla ya kukubali." : "Parents see these names before they agree."}</p>
              <label className="field"><span>{sw ? "Jina la shule" : "School name"}</span><input value={school} maxLength={80} onChange={(e) => setSchool(e.target.value)} /></label>
              <label className="field"><span>{sw ? "Jina la darasa" : "Class name"}</span><input value={name} maxLength={40} placeholder={sw ? "kwa mfano 5 Bluu" : "for example 5 Blue"} onChange={(e) => setName(e.target.value)} /></label>
              <button type="submit" disabled={busy || !school.trim() || !name.trim()}>{sw ? "Unda darasa" : "Make the class"}</button>
              {problem && <p className="banner try" role="alert">{problem}</p>}
            </form>
          </>
        )}
      </div>
    </details>
  );
}

function OneClass({ api, locale, pack, cls, open, onOpen, onReload }: { api: DuniaApi; locale: Locale; pack: ContentPack; cls: SchoolClass; open: boolean; onOpen: () => void; onReload: () => Promise<void> }) {
  const sw = locale === "sw";
  const [state, setState] = useState<TableState>({ kind: "loading" });
  const [closing, setClosing] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const asked = useRef(0);

  /** The table can be newer than the list it was opened from. */
  const children = open && state.kind === "ready" ? state.table.children.length : cls.children;

  const load = async () => {
    const mine = ++asked.current;
    setState({ kind: "loading" });
    try {
      const table = await api.classTable(cls.id, pack.id, locale);
      if (mine === asked.current) setState({ kind: "ready", table });
    } catch (e) {
      if (mine !== asked.current) return;
      setState({ kind: "failed", message: problemText(e, "other", locale) });
      if (gone(e)) void onReload(); // closed on another phone, or its year is over
    }
  };
  useEffect(() => {
    if (open) void load();
    return () => void asked.current++; // a late answer for a closed table is dropped
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pack.id, locale]);

  const attempt = async (what: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await what();
      await onReload();
    } catch (e) {
      if (gone(e)) await onReload();
      else setProblem(problemText(e, "confirm", locale));
    }
    setBusy(false);
  };

  return (
    <section className="stack class-card" aria-label={cls.className}>
      <h4>{cls.className}<br /><small className="muted">{cls.schoolName}, {sw ? `watoto ${children}` : `${children} ${children === 1 ? "child" : "children"}`}</small></h4>
      {cls.code ? (
        <>
          <p>{sw ? "Msimbo wa wazazi" : "Code for parents"}: <strong className="code">{cls.code}</strong><br /><small className="muted">{sw ? "Hufanya kazi hadi" : "Works until"} {dayText(dayHere(new Date(cls.codeExpiresAt!)), locale)}</small></p>
          <p className="muted">{sw ? "Mzazi: Eneo la mzazi, Darasa la shule, andika msimbo." : "Parents: open Parent area, then School class, and type the code."}</p>
        </>
      ) : (
        <p className="muted">{sw ? "Hakuna msimbo unaofanya kazi. Watoto waliomo wanabaki." : "No code is working now. Children already in the class stay."}</p>
      )}
      <div className="row">
        <button className="primary" aria-expanded={open} onClick={onOpen}>{open ? (sw ? "Funga jedwali" : "Hide the table") : sw ? "Fungua jedwali" : "Open the table"}</button>
        <button disabled={busy} onClick={() => void attempt(() => api.newClassCode(cls.id))}>{sw ? "Msimbo mpya" : "New code"}</button>
        {cls.code && <button disabled={busy} onClick={() => void attempt(() => api.stopClassCode(cls.id))}>{sw ? "Simamisha msimbo" : "Stop this code"}</button>}
      </div>
      {open && (
        <div>
          <h5>{t(pack.title, locale)}</h5>
          {state.kind === "loading" && <p className="muted" role="status">{sw ? "Inapakia jedwali..." : "Loading the table..."}</p>}
          {state.kind === "failed" && (
            <div className="stack">
              <p className="banner try" role="alert">{sw ? "Hatukuweza kupakia jedwali." : "We could not load the table."} {state.message}</p>
              <button onClick={() => void load()}>{sw ? "Jaribu tena" : "Try again"}</button>
            </div>
          )}
          {state.kind === "ready" && (
            <ClassTableView
              table={state.table}
              locale={locale}
              today={dayHere(new Date())}
              onRemove={(id) => void attempt(async () => {
                await api.removeFromClass(cls.id, id).catch((e: unknown) => { if (!gone(e)) throw e; }); // already gone is what was asked
                await load();
              })}
            />
          )}
        </div>
      )}
      {closing ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void attempt(() => api.closeClass(cls.id, password)); }} noValidate>
          <p>{sw ? "Kufunga darasa kunawatoa watoto wote. Hawapotezi maendeleo yao, lakini hutaona jedwali tena." : "Closing the class takes every child out of it. They keep all their progress, but you will not see the table again."}</p>
          <PasswordField label={sw ? "Nenosiri lako" : "Your password"} value={password} onChange={setPassword} isNew={false} locale={locale} />
          <div className="row">
            <button className="danger" type="submit" disabled={busy || !password}>{sw ? "Funga darasa" : "Close the class"}</button>
            <button type="button" onClick={() => { setClosing(false); setPassword(""); setProblem(null); }}>{sw ? "Ghairi" : "Cancel"}</button>
          </div>
        </form>
      ) : (
        <button className="link" onClick={() => setClosing(true)}>{sw ? "Funga darasa hili" : "Close this class"}</button>
      )}
      {problem && <p className="banner try" role="alert">{problem}</p>}
    </section>
  );
}
