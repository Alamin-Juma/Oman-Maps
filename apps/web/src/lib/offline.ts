/**
 * Register the offline shell (ADR-0011). Production builds only: the development server changes its
 * files all the time, and a cached copy would hide those changes.
 * @param onReady called once the worker is active, so the app can say it works offline.
 */
export function registerOfflineShell(onReady: () => void): void {
  if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(() => navigator.serviceWorker.ready)
    .then(() => onReady())
    .catch(() => {
      /* no offline shell on this browser: the app still works online */
    });
}
