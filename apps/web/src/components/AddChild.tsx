import { useState } from "react";
import type { Locale } from "@dunialab/content";
import { problemText } from "../lib/account.js";
import type { DuniaApi, Profile } from "../lib/api.js";
import { PICTURES, PICTURES_TO_CHOOSE } from "../lib/pictures.js";
import { PicturePad } from "./PicturePad.js";

export const POLICY_VERSION = "2026-11";

/** Consent comes first, every time: it is ticked for this child, by whoever is holding the phone now. */
export function AddChild({ api, locale, grade, onAdded, onCancel }: { api: DuniaApi; locale: Locale; grade: number; onAdded: (child: Profile, pictures: string[]) => void; onCancel?: () => void }) {
  const sw = locale === "sw";
  const [consented, setConsented] = useState(false);
  const [nickname, setNickname] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const names = PICTURES.filter((p) => chosen.includes(p.id)).map((p) => (sw ? p.sw : p.id));
  const add = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api.consent(POLICY_VERSION);
      onAdded(await api.addProfile(nickname, grade, chosen), chosen);
    } catch (e) {
      setProblem(problemText(e, "other", locale));
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <label className="consent">
        <input type="checkbox" checked={consented} onChange={(e) => setConsented(e.target.checked)} />
        <span>
          {sw
            ? "Mimi ni mzazi/mlezi. Nakubali DuniaLab ihifadhi jina la utani, darasa na matokeo ya kujifunza ya mtoto wangu tu."
            : "I am the parent/guardian. I agree DuniaLab stores only my child's nickname, grade and learning results."}
        </span>
      </label>
      <input placeholder={sw ? "Jina la utani la mtoto" : "Child's nickname"} value={nickname} maxLength={24} onChange={(e) => setNickname(e.target.value)} />
      <p className="muted">{sw ? "Chagua picha 3 za siri:" : "Pick 3 secret pictures:"} {names.join(" · ")}</p>
      <PicturePad chosen={chosen} onChange={setChosen} locale={locale} disabled={busy} />
      {problem && <p className="banner try" role="alert">{problem}</p>}
      <button className="primary" disabled={busy || !consented || !nickname.trim() || chosen.length !== PICTURES_TO_CHOOSE} onClick={() => void add()}>
        {sw ? "Ongeza mtoto" : "Add child"}
      </button>
      {onCancel && <button className="link" onClick={onCancel}>{sw ? "Ghairi" : "Cancel"}</button>}
    </div>
  );
}
