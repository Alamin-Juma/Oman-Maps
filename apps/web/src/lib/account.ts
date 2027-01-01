/**
 * What a parent is told when an account request fails (findings register A1). Pure.
 *
 * Plain words and a next step: never the browser's "Failed to fetch", a status number or a server
 * message. A wrong password and an unknown email read the same, so the form does not reveal accounts.
 */
import type { Locale } from "@dunialab/content";
import { ApiError } from "./api.js";

export type AccountAction = "sign-in" | "create" | "change-password" | "ask-reset" | "use-reset" | "confirm" | "join-class" | "new-class" | "other";

/** The API's rule (`auth.controller.ts`); the API stays the authority. */
export const MIN_PASSWORD_LENGTH = 10;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailProblem(email: string, locale: Locale): string | null {
  if (EMAIL.test(email.trim())) return null;
  return locale === "sw" ? "Andika barua pepe kamili, kwa mfano amina@example.com." : "Enter your full email, for example amina@example.com.";
}
export function newPasswordProblem(password: string, locale: Locale): string | null {
  if (password.length >= MIN_PASSWORD_LENGTH) return null;
  return locale === "sw" ? `Nenosiri liwe na herufi ${MIN_PASSWORD_LENGTH} au zaidi.` : `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
}

/** The token in a reset link (`#reset=...`), or null. */
export const resetTokenIn = (hash: string): string | null => /^#reset=([\w-]{1,200})$/.exec(hash)?.[1] ?? null;

/** A mistake visible before anything is sent, or null. */
export function credentialsProblem(action: "sign-in" | "create", email: string, password: string, locale: Locale): string | null {
  const wrongEmail = emailProblem(email, locale);
  if (wrongEmail) return wrongEmail;
  if (!password) return locale === "sw" ? "Andika nenosiri lako." : "Enter your password.";
  return action === "create" ? newPasswordProblem(password, locale) : null;
}

/** True when no answer came from DuniaLab itself: no network, a time-out, or a gateway with nothing behind it. */
export const isUnreachable = (e: unknown): boolean => !(e instanceof ApiError) || [502, 503, 504].includes(e.status);

export function problemText(e: unknown, action: AccountAction, locale: Locale): string {
  const sw = locale === "sw";
  if (isUnreachable(e))
    return sw
      ? "Hatuwezi kufikia DuniaLab sasa. Angalia intaneti kisha ujaribu tena. Mtoto anaweza kuendelea kucheza."
      : "We cannot reach DuniaLab right now. Check the internet and try again. Your child can keep playing.";
  const { status } = e as ApiError;
  if (action === "sign-in" && (status === 401 || status === 400))
    return sw ? "Barua pepe na nenosiri havilingani. Angalia zote mbili kisha ujaribu tena." : "That email and password do not match. Check both and try again.";
  if (action === "create" && status === 409)
    return sw ? "Barua pepe hii tayari ina akaunti. Ingia badala yake." : "This email already has an account. Sign in instead.";
  if (action === "create" && status === 400)
    return sw
      ? `Angalia barua pepe, na utumie nenosiri la herufi ${MIN_PASSWORD_LENGTH} au zaidi.`
      : `Check the email, and use a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (action === "change-password" && status === 403)
    return sw ? "Nenosiri la sasa si sahihi. Halijabadilishwa." : "The current password is not right. Nothing was changed.";
  if (action === "join-class" && status === 404)
    return sw ? "Msimbo huu haufanyi kazi. Huenda ni wa zamani. Mwombe mwalimu msimbo mpya." : "This code does not work. It may be old. Ask the teacher for a new one.";
  if (action === "join-class" && status === 409) return sw ? "Darasa hili limejaa. Tafadhali mwambie mwalimu." : "This class is full. Please tell the teacher.";
  if (action === "join-class" && status === 412)
    return sw ? "Kwanza kubali ahadi yetu ya data, juu ya Eneo la mzazi." : "First agree to our data promise, at the top of the Parent area.";
  if (action === "new-class" && status === 409) return sw ? "Tayari una madarasa 10. Funga moja kwanza." : "You already have 10 classes. Close one first.";
  if ((action === "confirm" || action === "join-class") && status === 403)
    return sw ? "Nenosiri si sahihi. Hakuna kilichobadilishwa." : "That password is not right. Nothing was changed.";
  if (action === "ask-reset" && status === 501)
    return sw ? "Kuweka nenosiri jipya kwa barua pepe bado hakupatikani." : "Resetting a password by email is not available yet.";
  if (action === "use-reset" && (status === 410 || status === 400))
    return sw ? "Kiungo hiki kimekwisha muda au kimeshatumika. Omba kingine." : "This link has expired or was already used. Ask for a new one.";
  if (status === 429) return sw ? "Umejaribu mara nyingi. Subiri dakika chache kisha ujaribu tena." : "Too many tries. Wait a few minutes, then try again.";
  return sw ? "Kuna tatizo upande wetu. Tafadhali jaribu tena baadaye." : "Something went wrong on our side. Please try again soon.";
}
