import { useEffect, useState } from "react";
import type { ContentPack, Locale } from "@dunialab/content";
import { problemText } from "../lib/account.js";
import type { DuniaApi, Profile } from "../lib/api.js";
import { JoinClass } from "./JoinClass.js";
import { TeacherClasses, type ClassList } from "./TeacherClasses.js";

/** Both sides of a school class. Nothing at all where classes are not switched on (decision D7). */
export function Classes({ api, locale, pack, profiles }: { api: DuniaApi; locale: Locale; pack: ContentPack; profiles: Profile[] }) {
  const [list, setList] = useState<ClassList | { kind: "off" }>({ kind: "loading" });
  const load = async () => {
    try {
      const r = await api.classes();
      setList(r.available ? { kind: "ready", classes: r.classes } : { kind: "off" });
    } catch (e) {
      setList({ kind: "failed", message: problemText(e, "other", locale) });
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (list.kind === "off") return null;
  return (
    <>
      {profiles.length > 0 && list.kind !== "loading" && <JoinClass api={api} locale={locale} profiles={profiles} />}
      <TeacherClasses api={api} locale={locale} pack={pack} list={list} onReload={load} />
    </>
  );
}
