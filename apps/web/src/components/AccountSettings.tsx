import { useState, type FormEvent, type ReactNode } from "react";
import type { Locale } from "@dunialab/content";
import type { DuniaApi } from "../lib/api.js";
import { newPasswordProblem, problemText } from "../lib/account.js";
import { PasswordField } from "./PasswordField.js";

/** Change the password, or sign out on every phone (docs/briefs/parent-accounts.md). */
export function AccountSettings({ api, locale, onSignedOutEverywhere, children }: { api: DuniaApi; locale: Locale; onSignedOutEverywhere: () => void; children?: ReactNode }) {
  const sw = locale === "sw";
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const attempt = async (action: "change-password" | "other", request: () => Promise<unknown>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      await request();
      done();
    } catch (err) {
      setNote({ ok: false, text: problemText(err, action, locale) });
    } finally {
      setBusy(false);
    }
  };
  const change = (e: FormEvent) => {
    e.preventDefault();
    const mistake = current ? newPasswordProblem(next, locale) : sw ? "Andika nenosiri lako la sasa." : "Enter your current password.";
    if (mistake) return setNote({ ok: false, text: mistake });
    void attempt("change-password", () => api.changePassword(current, next), () => {
      setCurrent("");
      setNext("");
      setNote({ ok: true, text: sw ? "Nenosiri limebadilishwa. Simu nyingine zimetolewa." : "Password changed. Your other phones are signed out." });
    });
  };

  return (
    <details className="account">
      <summary>{sw ? "Akaunti na nenosiri" : "Account and password"}</summary>
      <form className="stack" onSubmit={change} noValidate>
        <PasswordField label={sw ? "Nenosiri la sasa" : "Current password"} value={current} onChange={setCurrent} isNew={false} locale={locale} />
        <PasswordField label={sw ? "Nenosiri jipya" : "New password"} value={next} onChange={setNext} isNew locale={locale} />
        <button type="submit" disabled={busy}>{sw ? "Badilisha nenosiri" : "Change password"}</button>
      </form>
      {note && <p className={`banner ${note.ok ? "info" : "try"}`} role={note.ok ? "status" : "alert"}>{note.text}</p>}
      {confirming ? (
        <div className="stack">
          <p>{sw ? "Kutoka kwenye simu zote, pamoja na hii? Maendeleo ya mtoto yanabaki." : "Sign out on every phone, including this one? Your child's progress is kept."}</p>
          <div className="row">
            <button className="primary" disabled={busy} onClick={() => void attempt("other", () => api.logoutAll(), onSignedOutEverywhere)}>{sw ? "Ndiyo, toka" : "Yes, sign out"}</button>
            <button onClick={() => setConfirming(false)}>{sw ? "Hapana" : "No"}</button>
          </div>
        </div>
      ) : (
        <button className="link" onClick={() => setConfirming(true)}>{sw ? "Toka kwenye simu zote" : "Sign out on all phones"}</button>
      )}
      {children}
    </details>
  );
}
