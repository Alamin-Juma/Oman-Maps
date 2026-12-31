import { useEffect, useState, type FormEvent } from "react";
import type { Locale } from "@dunialab/content";
import { problemText } from "../lib/account.js";
import type { DuniaApi, Profile } from "../lib/api.js";
import type { Family } from "../lib/family.js";
import { PICTURES_TO_CHOOSE } from "../lib/pictures.js";
import { PasswordField } from "./PasswordField.js";
import { PicturePad } from "./PicturePad.js";

interface Props {
  family: Family;
  api: DuniaApi;
  locale: Locale;
  /** The child whose pictures are asked for; null shows the names. */
  asking: string | null;
  onAsk: (childId: string | null) => void;
  /** The pictures were right (or were just chosen by the parent). */
  onOpened: (child: Profile) => void;
}

/** A child opens their own progress with three pictures, with or without a connection (docs/briefs/shared-phone.md). */
export function WhoIsPlaying({ family, api, locale, asking, onAsk, onOpened }: Props) {
  const sw = locale === "sw";
  const child = family.children.find((c) => c.id === asking);
  return (
    <section className="panel who" aria-label={sw ? "Nani anacheza?" : "Who is playing?"}>
      {child ? (
        <Pictures key={child.id} {...{ family, api, locale, child, onAsk, onOpened }} />
      ) : (
        <>
          <h2>{sw ? "Nani anacheza?" : "Who is playing?"}</h2>
          <div className="names">
            {family.children.map((c) => <button key={c.id} className="primary" onClick={() => onAsk(c.id)}>{c.nickname}</button>)}
          </div>
          <p className="muted">{sw ? "Unaweza pia kucheza bila kuchagua jina." : "You can also play without choosing a name."}</p>
        </>
      )}
    </section>
  );
}

function Pictures({ family, api, locale, child, onAsk, onOpened }: Omit<Props, "asking"> & { child: Profile }) {
  const sw = locale === "sw";
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [forgot, setForgot] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const choose = async (pictures: string[]) => {
    setChosen(pictures);
    setMessage(null);
    if (pictures.length < PICTURES_TO_CHOOSE) return;
    setBusy(true);
    const result = await family.open(child.id, pictures, Date.now(), async (p) => (await api.checkPictures(child.id, p)).right);
    setBusy(false);
    setChosen([]);
    if (result.kind === "right") onOpened(child);
    else if (result.kind === "wait") setWait(result.seconds);
    else if (result.kind === "wrong") setMessage(sw ? "Si picha hizo. Jaribu tena." : "Not those pictures. Try again.");
    else setMessage(sw ? "Mara ya kwanza kwenye simu hii inahitaji intaneti. Unaweza kucheza bila jina." : "The first time on this phone needs the internet. You can play without a name.");
  };

  if (forgot) return <NewPictures {...{ family, api, locale, child, onOpened }} onBack={() => setForgot(false)} />;
  return (
    <>
      <h2>{sw ? `${child.nickname}, gusa picha zako 3` : `${child.nickname}, tap your 3 pictures`}</h2>
      <PicturePad chosen={chosen} onChange={(p) => void choose(p)} locale={locale} disabled={busy || wait > 0} />
      {wait > 0 ? (
        <p className="banner try" role="status">{sw ? `Subiri sekunde ${wait}, kisha ujaribu tena.` : `Wait ${wait} second${wait === 1 ? "" : "s"}, then try again.`}</p>
      ) : message && <p className="banner try" role="status">{message}</p>}
      <div className="row between">
        <button className="link" onClick={() => onAsk(null)}>{sw ? "Rudi" : "Back"}</button>
        <button className="link" onClick={() => { setChosen([]); setForgot(true); }}>{sw ? "Umesahau picha?" : "Forgot the pictures?"}</button>
      </div>
    </>
  );
}

/** Only the parent's password can replace a child's pictures. */
function NewPictures({ family, api, locale, child, onOpened, onBack }: Pick<Props, "family" | "api" | "locale" | "onOpened"> & { child: Profile; onBack: () => void }) {
  const sw = locale === "sw";
  const [password, setPassword] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const changed = await api.setPictures(child.id, password, chosen);
      family.update(family.children.map((c) => (c.id === changed.id ? changed : c)));
      await family.remember(changed.id, chosen);
      onOpened(changed);
    } catch (err) {
      setProblem(problemText(err, "confirm", locale));
      setBusy(false);
    }
  };
  return (
    <form className="stack" data-parent-area onSubmit={(e) => void save(e)} noValidate>
      <h2>{sw ? `Picha mpya za ${child.nickname}` : `New pictures for ${child.nickname}`}</h2>
      <p className="muted">{sw ? "Kwa mzazi: andika nenosiri lako, kisha mtoto achague picha 3 mpya." : "For the parent: type your password, then let your child choose 3 new pictures."}</p>
      <PasswordField label={sw ? "Nenosiri la mzazi" : "Parent's password"} value={password} onChange={setPassword} isNew={false} locale={locale} />
      <PicturePad chosen={chosen} onChange={setChosen} locale={locale} disabled={busy} />
      {problem && <p className="banner try" role="alert">{problem}</p>}
      <button className="primary" type="submit" disabled={busy || !password || chosen.length !== PICTURES_TO_CHOOSE}>{sw ? "Hifadhi picha mpya" : "Save new pictures"}</button>
      <button className="link" type="button" onClick={onBack}>{sw ? "Rudi" : "Back"}</button>
    </form>
  );
}
