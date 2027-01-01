import { useState, type FormEvent } from "react";
import type { Locale } from "@dunialab/content";
import { problemText } from "../lib/account.js";
import { ApiError, type DuniaApi, type Profile } from "../lib/api.js";
import { PasswordField } from "./PasswordField.js";

/**
 * Delete one child, or the whole account, for ever (docs/briefs/delete-my-data.md). The password is typed each time, and
 * "deleted" is said only once the server has confirmed it.
 */
export function DeleteData({ api, locale, profiles, onChildDeleted, onAccountDeleted }: { api: DuniaApi; locale: Locale; profiles: Profile[]; onChildDeleted: (child: Profile) => void; onAccountDeleted: () => void }) {
  const sw = locale === "sw";
  /** What is about to be deleted: a child, the account, or nothing yet. */
  const [target, setTarget] = useState<Profile | "account" | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const pick = (next: Profile | "account" | null) => {
    setTarget(next);
    setPassword("");
    setNote(null);
  };

  const remove = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    setNote(null);
    try {
      if (target === "account") {
        await api.deleteAccount(password);
        return onAccountDeleted();
      }
      await api.deleteProfile(target.id, password).catch((err: unknown) => {
        // Already gone: deleted on another phone, or our first request arrived and its answer did not.
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      });
      onChildDeleted(target);
      pick(null);
      setNote({ ok: true, text: sw ? `Data ya ${target.nickname} imefutwa.` : `${target.nickname}'s data is deleted.` });
    } catch (err) {
      setNote({ ok: false, text: problemText(err, "confirm", locale) });
    }
    setBusy(false);
  };

  return (
    <div className="stack">
      <h4>{sw ? "Futa data" : "Delete data"}</h4>
      {target === null ? (
        <>
          {profiles.map((p) => <button key={p.id} className="link" onClick={() => pick(p)}>{sw ? `Futa data ya ${p.nickname}` : `Delete ${p.nickname}'s data`}</button>)}
          <button className="link" onClick={() => pick("account")}>{sw ? "Futa akaunti yote" : "Delete the whole account"}</button>
        </>
      ) : (
        <form className="stack" onSubmit={(e) => void remove(e)} noValidate>
          <p>
            {target === "account"
              ? sw
                ? "Hii inafuta akaunti yako, watoto wote na majibu yao yote, kila mahali, na kufunga madarasa uliyounda. Haiwezi kurudishwa."
                : "This deletes your account, every child and all their answers, everywhere, and closes any class you made. It cannot be undone."
              : sw
                ? `Hii inafuta jina la ${target.nickname} na majibu yake yote, kila mahali. Haiwezi kurudishwa.`
                : `This deletes ${target.nickname}'s name and all their answers, everywhere. It cannot be undone.`}
          </p>
          <PasswordField label={sw ? "Nenosiri lako" : "Your password"} value={password} onChange={setPassword} isNew={false} locale={locale} />
          <div className="row">
            <button className="danger" type="submit" disabled={busy || !password}>{sw ? "Futa kabisa" : "Delete for ever"}</button>
            <button type="button" disabled={busy} onClick={() => pick(null)}>{sw ? "Ghairi" : "Cancel"}</button>
          </div>
        </form>
      )}
      {note && <p className={`banner ${note.ok ? "info" : "try"}`} role={note.ok ? "status" : "alert"}>{note.text}</p>}
    </div>
  );
}

/** Works signed out and with no connection: whatever an earlier family left on this phone can always be removed. */
export function ErasePhone({ locale, waiting, onErase }: { locale: Locale; waiting: number; onErase: () => void }) {
  const sw = locale === "sw";
  const [confirming, setConfirming] = useState(false);
  if (!confirming) return <button className="link" onClick={() => setConfirming(true)}>{sw ? "Futa kila kitu kilichohifadhiwa kwenye simu hii" : "Delete everything saved on this phone"}</button>;
  return (
    <div className="stack">
      <p>
        {sw ? "Hii inafuta maendeleo yote yaliyohifadhiwa kwenye simu hii." : "This deletes all the progress saved on this phone."}{" "}
        {waiting > 0 && (sw ? `Majibu ${waiting} hayajatumwa bado na yatapotea.` : `${waiting} answer${waiting === 1 ? " was" : "s were"} never sent and will be lost.`)}
      </p>
      <div className="row">
        <button className="danger" onClick={onErase}>{sw ? "Ndiyo, futa" : "Yes, delete"}</button>
        <button onClick={() => setConfirming(false)}>{sw ? "Hapana" : "No"}</button>
      </div>
    </div>
  );
}
