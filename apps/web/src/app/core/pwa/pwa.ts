import { isDevMode } from '@angular/core';

/**
 * A telepített app (ADR-0017). Aki csak a böngészőben nézi az oldalt, annál a mentett kedvencein kívül
 * (ADR-0023) semmit nem tárolunk; a service worker és az utolsó nézet csak telepítés után él.
 */
const LAST_VIEW = 'mj-last-view';
/** A régi cím a meteojoy.com-ra irányít át; egy ott telepített service worker ezt elfedné. */
const MOVED_HOST = 'meteojoy.pages.dev';

/** A kezdőképernyőről megnyitott app ablakában futunk-e. */
const installed = () => matchMedia('(display-mode: standalone)').matches;

/** Az ikonról megnyitott app az utolsó térképnézettel indul; a router indulása előtt kell hívni. */
export function restoreLastView(): void {
  if (!installed() || location.pathname !== '/' || location.search) return;
  try {
    const view = localStorage.getItem(LAST_VIEW);
    if (view) history.replaceState(null, '', `/?${view}`);
  } catch {
    // letiltott tárhely: az alapnézettel indul
  }
}

/** A térkép URL-paramétereiből a hely, a tevékenység és a nyelv; a nap nem, mert elmúlik. */
export function rememberView(params: Record<string, string | undefined>): void {
  if (!installed()) return;
  const view = new URLSearchParams();
  for (const key of ['a', 'lat', 'lon', 'z', 'p', 'm', 'lang']) {
    const value = params[key];
    if (value) view.set(key, value);
  }
  try {
    localStorage.setItem(LAST_VIEW, view.toString());
  } catch {
    // letiltott vagy megtelt tárhely: a következő indulás az alapnézet
  }
}

/** Offline működés: a telepítés pillanatában, vagy (iOS-en, ahol nincs jelzés) az első indításkor. */
export function registerWorker(): void {
  if (isDevMode() || location.hostname === MOVED_HOST || !('serviceWorker' in navigator)) return;
  const register = () => void navigator.serviceWorker.register('sw.js').catch(console.error);
  addEventListener('appinstalled', register);
  if (installed()) addEventListener('load', register); // a térkép fájljai előbb érjenek be
}
