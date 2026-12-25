import { useState } from "react";
import type { Locale } from "@dunialab/content";
import { MIN_PASSWORD_LENGTH } from "../lib/account.js";

/** A labelled password box with show and hide. `isNew` tells the phone's password manager to offer a new one. */
export function PasswordField({ label, value, onChange, isNew, locale }: { label: string; value: string; onChange: (v: string) => void; isNew: boolean; locale: Locale }) {
  const sw = locale === "sw";
  const [shown, setShown] = useState(false);
  return (
    <>
      <label className="field">
        <span>{label}</span>
        <input
          type={shown ? "text" : "password"}
          placeholder={isNew ? (sw ? `nenosiri (herufi ${MIN_PASSWORD_LENGTH}+)` : `password (${MIN_PASSWORD_LENGTH}+ characters)`) : sw ? "nenosiri" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={isNew ? "new-password" : "current-password"}
          autoCapitalize="none"
        />
      </label>
      <button type="button" className="link show-password" onClick={() => setShown(!shown)}>
        {shown ? (sw ? "Ficha nenosiri" : "Hide password") : sw ? "Onyesha nenosiri" : "Show password"}
      </button>
    </>
  );
}
