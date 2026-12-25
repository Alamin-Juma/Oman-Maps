import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@dunialab/content";
import type { DuniaApi } from "../lib/api.js";
import { newPasswordProblem, problemText } from "../lib/account.js";
import { PasswordField } from "./PasswordField.js";

/** Opened from the link in a reset email. */
export function ResetPassword({ api, token, locale, onChanged, onClose }: { api: DuniaApi; token: string; locale: Locale; onChanged: () => void; onClose: () => void }) {
  const sw = locale === "sw";
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []); // the panel is below the map on a phone: bring it into view

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const mistake = newPasswordProblem(password, locale);
    setProblem(mistake);
    if (mistake) return;
    setBusy(true);
    try {
      await api.confirmPasswordReset(token, password);
      setDone(true);
      onChanged();
    } catch (err) {
      setProblem(problemText(err, "use-reset", locale));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" data-parent-area>
      <h3 ref={heading} tabIndex={-1}>{sw ? "Weka nenosiri jipya" : "Set a new password"}</h3>
      {done ? (
        <p className="banner info" role="status">
          {sw ? "Nenosiri limebadilishwa, na simu zote zimetolewa. Ingia kwa nenosiri jipya." : "Your password is changed, and every phone is signed out. Sign in with the new password."}
        </p>
      ) : (
        <form className="stack" onSubmit={(e) => void submit(e)} noValidate>
          <PasswordField label={sw ? "Nenosiri jipya" : "New password"} value={password} onChange={setPassword} isNew locale={locale} />
          {problem && <p className="banner try" role="alert">{problem}</p>}
          <button type="submit" className="primary" disabled={busy}>{sw ? "Hifadhi nenosiri" : "Save password"}</button>
        </form>
      )}
      <button className="link" onClick={onClose}>{done ? (sw ? "Sawa" : "OK") : sw ? "Funga" : "Close"}</button>
    </section>
  );
}
