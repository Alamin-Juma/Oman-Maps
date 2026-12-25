import { useRef, useState, type FormEvent } from "react";
import type { Locale } from "@dunialab/content";
import type { DuniaApi } from "../lib/api.js";
import { credentialsProblem, emailProblem, isUnreachable, problemText } from "../lib/account.js";
import { PasswordField } from "./PasswordField.js";

/**
 * Sign in, or create an account: one at a time, so a phone's password manager knows which it is.
 * It exists only while nobody is signed in, so nothing typed here is left for the next person.
 */
export function SignInForm({ api, locale, onSignedIn }: { api: DuniaApi; locale: Locale; onSignedIn: (token: string) => void }) {
  const sw = locale === "sw";
  const [mode, setMode] = useState<"sign-in" | "create" | "forgot">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<{ text: string; unreachable: boolean } | null>(null);
  /** One request at a time: a second press must not send a second one (CR6). */
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const creating = mode === "create";
  const forgot = mode === "forgot";
  /** A reset link was asked for (not necessarily sent: the server does not say which emails have accounts). */
  const [asked, setAsked] = useState(false);
  const goTo = (next: typeof mode) => {
    setMode(next);
    setProblem(null);
    setAsked(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    const mistake = mode === "forgot" ? emailProblem(email, locale) : credentialsProblem(mode, email, password, locale);
    setAsked(false);
    setProblem(mistake ? { text: mistake, unreachable: false } : null);
    if (mistake) return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (mode === "forgot") {
        await api.requestPasswordReset(email.trim(), locale);
        setAsked(true);
        return;
      }
      const { token } = await (creating ? api.register(email.trim(), password) : api.login(email.trim(), password));
      onSignedIn(token);
    } catch (err) {
      setProblem({ text: problemText(err, mode === "forgot" ? "ask-reset" : mode, locale), unreachable: isUnreachable(err) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <form className="stack" onSubmit={(e) => void submit(e)} noValidate>
      <h4>{forgot ? (sw ? "Umesahau nenosiri?" : "Forgot your password?") : creating ? (sw ? "Fungua akaunti ya mzazi" : "New parent account") : sw ? "Karibu tena" : "Welcome back"}</h4>
      <label className="field">
        <span>{sw ? "Barua pepe" : "Email"}</span>
        <input type="email" placeholder={sw ? "barua pepe" : "email"} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" />
      </label>
      {!forgot && <PasswordField label={sw ? "Nenosiri" : "Password"} value={password} onChange={setPassword} isNew={creating} locale={locale} />}
      {creating && <p className="muted">{sw ? "Sentensi fupi unayoikumbuka ni nenosiri zuri." : "A short sentence you will remember makes a good password."}</p>}
      {problem && (
        <p className="banner try" role="alert">
          {problem.text}
          {import.meta.env.DEV && problem.unreachable && <><br />Developer: the API is not running. Stop this and use: npm run dev</>}
        </p>
      )}
      {asked && (
        <p className="banner info" role="status">
          {sw
            ? "Kama barua pepe hii ina akaunti, tumetuma kiungo. Kinafanya kazi mara moja, kwa dakika 30. Angalia pia barua taka."
            : "If this email has an account, a link is on its way. It works once, for 30 minutes. Check your spam folder too."}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy}>
        {forgot ? (sw ? "Nitumie kiungo" : "Send me a link") : creating ? (sw ? "Fungua akaunti" : "Create account") : sw ? "Ingia" : "Sign in"}
      </button>
      <button type="button" className="link" disabled={busy} onClick={() => goTo(mode === "sign-in" ? "create" : "sign-in")}>
        {forgot ? (sw ? "Rudi kuingia" : "Back to sign in") : creating ? (sw ? "Una akaunti? Ingia" : "Sign in instead") : sw ? "Mgeni hapa? Jisajili" : "Create an account"}
      </button>
      {mode === "sign-in" && (
        <button type="button" className="link" disabled={busy} onClick={() => goTo("forgot")}>{sw ? "Umesahau nenosiri?" : "Forgot your password?"}</button>
      )}
    </form>
  );
}
