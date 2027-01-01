/** The parent's side of a class: read what joining means, decide, see it, stop it (docs/briefs/teacher-classes.md). */
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@dunialab/content";
import { problemText } from "../lib/account.js";
import { ApiError, type DuniaApi, type FoundClass, type Membership, type Profile } from "../lib/api.js";
import { dayText } from "./ClassTable.js";
import { PasswordField } from "./PasswordField.js";

/** Everything a parent needs to know before saying yes. */
export function ClassPromise({ found, child, locale }: { found: FoundClass; child: Pick<Profile, "nickname" | "grade">; locale: Locale }) {
  const sw = locale === "sw";
  const name = child.nickname;
  return (
    <>
      <p><strong>{found.schoolName}</strong><br />{found.className}, {sw ? "Darasa la" : "Grade"} {found.grade}</p>
      {found.grade !== child.grade && <p className="banner try">{sw ? `Darasa hili ni la ${found.grade}. ${name} yuko darasa la ${child.grade}.` : `This class is for Grade ${found.grade}. ${name} is in Grade ${child.grade}.`}</p>}
      <p>
        {sw
          ? `Mwalimu ataona jina la utani la ${name}, ujuzi ambao ${name} ameelewa au anafanyia mazoezi, siku ya jibu la mwisho, na kile ambacho darasa zima linapaswa kufanyia mazoezi tena.`
          : `The teacher will see ${name}'s nickname, which skills ${name} has mastered or is practising, the day of the last answer, and what the class as a whole should practise again.`}
      </p>
      <p>{sw ? "Mwalimu hataona barua pepe yako, majibu wala maelezo ya mtoto. Unaweza kuacha wakati wowote." : "The teacher will not see your email, any answer or any explanation. You can stop at any time."}</p>
      <p className="banner info">{sw ? "DuniaLab haijathibitisha aliyeunda darasa hili. Endelea tu ikiwa mwalimu wa mtoto wako ndiye aliyekupa msimbo." : "DuniaLab has not checked who made this class. Go on only if your child's own teacher gave you the code."}</p>
    </>
  );
}

type Places = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; list: Membership[] };

export function JoinClass({ api, locale, profiles }: { api: DuniaApi; locale: Locale; profiles: Profile[] }) {
  const sw = locale === "sw";
  const [places, setPlaces] = useState<Places>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [found, setFound] = useState<FoundClass | null>(null);
  const [childId, setChildId] = useState(profiles.length === 1 ? profiles[0]!.id : "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const child = profiles.find((p) => p.id === childId);
  /** Only the newest list counts: one asked for before a change must not undo it on the screen. */
  const asked = useRef(0);

  const load = async () => {
    const mine = ++asked.current;
    const next: Places = await api.memberships().then(
      (r) => ({ kind: "ready", list: r.memberships }),
      (e: unknown) => ({ kind: "failed", message: problemText(e, "other", locale) }),
    );
    if (mine === asked.current) setPlaces(next);
  };
  const ids = profiles.map((p) => p.id).join();
  useEffect(() => {
    void load();
    return () => void asked.current++;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  const attempt = async (what: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const done = await what();
      if (done) setNote({ ok: true, text: done });
    } catch (e) {
      setNote({ ok: false, text: problemText(e, "join-class", locale) });
    }
    setBusy(false);
  };
  const stop = () => {
    setFound(null);
    setPassword("");
  };
  const look = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      setFound(await api.lookAtClass(code));
      return null;
    });
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    if (!child) return;
    void attempt(async () => {
      const r = await api.joinClass(code, child.id, password);
      stop();
      setCode("");
      await load();
      return sw ? `${child.nickname} sasa yuko katika ${r.className}, ${r.schoolName}.` : `${child.nickname} is now in ${r.className}, ${r.schoolName}.`;
    });
  };
  const leave = (m: Membership, name: string) =>
    void attempt(async () => {
      await api.leaveClass(m.id).catch((e: unknown) => {
        // The teacher removed the child, or closed the class, first: what was asked is done.
        if (!(e instanceof ApiError && e.status === 404)) throw e;
      });
      await load();
      return sw ? `${name} ametolewa. Mwalimu haoni tena maendeleo yake.` : `${name} is out of the class. The teacher can no longer see their progress.`;
    });

  return (
    <details className="account">
      <summary>{sw ? "Darasa la shule" : "School class"}</summary>
      <div className="stack">
        {places.kind === "loading" && <p className="muted" role="status">{sw ? "Inapakia..." : "Loading..."}</p>}
        {places.kind === "failed" && (
          <>
            <p className="banner try" role="alert">{sw ? "Hatukuweza kuona madarasa ya watoto wako." : "We could not check which classes your children are in."} {places.message}</p>
            <button onClick={() => void load()}>{sw ? "Jaribu tena" : "Try again"}</button>
          </>
        )}
        {places.kind === "ready" && places.list.map((m) => {
          const name = profiles.find((p) => p.id === m.profileId)?.nickname ?? (sw ? "Mtoto" : "Your child");
          return (
            <div key={m.id} className="stack">
              <span>{sw ? `${name} yuko katika ${m.className}, ${m.schoolName}, tangu ${dayText(m.joinedOn, locale)}.` : `${name} is in ${m.className}, ${m.schoolName}, since ${dayText(m.joinedOn, locale)}.`}</span>
              <button disabled={busy} onClick={() => leave(m, name)}>{sw ? `Mtoe ${name} darasani` : `Take ${name} out of this class`}</button>
            </div>
          );
        })}
        {found === null ? (
          <form className="stack" onSubmit={look} noValidate>
            <label className="field">
              <span>{sw ? "Msimbo wa darasa kutoka kwa mwalimu" : "Class code from the teacher"}</span>
              <input value={code} maxLength={20} onChange={(e) => setCode(e.target.value)} placeholder="BCDF-2345" autoComplete="off" autoCapitalize="characters" />
            </label>
            <button type="submit" disabled={busy || !code.trim()}>{sw ? "Tazama darasa" : "See the class"}</button>
          </form>
        ) : (
          <form className="stack" onSubmit={join} noValidate>
            {profiles.length > 1 && (
              <label className="field">
                <span>{sw ? "Mtoto gani?" : "Which child?"}</span>
                <select value={childId} onChange={(e) => setChildId(e.target.value)}>
                  <option value="">{sw ? "Chagua mtoto" : "Choose child"}</option>
                  {profiles.map((p) => <option key={p.id} value={p.id}>{p.nickname}</option>)}
                </select>
              </label>
            )}
            {child ? (
              <>
                <ClassPromise found={found} child={child} locale={locale} />
                <PasswordField label={sw ? "Nenosiri lako" : "Your password"} value={password} onChange={setPassword} isNew={false} locale={locale} />
              </>
            ) : (
              <p><strong>{found.schoolName}</strong><br />{found.className}</p>
            )}
            <div className="row">
              {child && <button className="primary" type="submit" disabled={busy || !password}>{sw ? `Ndiyo, ${child.nickname} ajiunge` : `Yes, let ${child.nickname} join`}</button>}
              <button type="button" disabled={busy} onClick={stop}>{sw ? "Ghairi" : "Cancel"}</button>
            </div>
          </form>
        )}
        {note && <p className={`banner ${note.ok ? "info" : "try"}`} role={note.ok ? "status" : "alert"}>{note.text}</p>}
      </div>
    </details>
  );
}
