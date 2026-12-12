import { Capacitor } from '@capacitor/core';

// Runs only inside the iPhone app (Capacitor); on the website it does nothing.
//
// The app's screens load from inside the app, so every `fetch('/api/...')` in the UI is sent to
// the live site instead, signed in with the session token the API hands the app at login (the
// website's cookie doesn't reach the app). The token is kept on the device until sign-out.

// The site's main address (www. redirects here; the app can't follow a redirect on a cross-origin
// API call, which shows up as "Load failed").
const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN ?? 'https://golfmajorspool.com';
const TOKEN_KEY = 'gmp-native-session-token';

export const isNativeApp = typeof window !== 'undefined' && Capacitor.isNativePlatform();

// A file that lives only on the website (kept out of the app bundle, like the how-to video): the
// app loads it from the live site, the website from its own address.
export function siteFileUrl(path: string) {
  return isNativeApp ? `${API_ORIGIN}${path}` : path;
}

// iOS slides the page up to keep a focused text box above the keyboard, and inside an app it
// doesn't always slide it back when the keyboard closes: the page is left shifted up (header
// under the status bar). Call after a form is done (e.g. signed in): closes the keyboard, then
// returns to the top once the keyboard has finished animating away.
export function settleViewAfterKeyboard() {
  if (!isNativeApp) return;
  const active = document.activeElement;
  if (active instanceof HTMLElement) active.blur();
  window.setTimeout(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' }), 350);
}

// Whenever the keyboard closes anywhere (focus leaves all text boxes), nudge the page so iOS
// re-settles it in place instead of leaving it shifted.
function installKeyboardSettle() {
  document.addEventListener('focusout', () => {
    window.setTimeout(() => {
      const active = document.activeElement;
      const typing = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement;
      if (!typing) window.scrollTo({ top: window.scrollY, left: 0, behavior: 'auto' });
    }, 350);
  });
}

function readToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage unavailable: the user just signs in again next launch.
  }
}

function installApiBridge() {
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('X-Client-Platform', 'native');
    const token = readToken();
    if (token) headers.set('X-Session-Token', token);

    const response = await originalFetch(`${API_ORIGIN}${url}`, { ...init, headers, credentials: 'omit' });

    const path = url.split('?')[0];
    if (response.ok && /^\/api\/auth\/(login|register|reset-password)$/.test(path)) {
      // Save the new session before the UI makes its next request.
      const body = (await response.clone().json().catch(() => null)) as { sessionToken?: string } | null;
      if (body?.sessionToken) writeToken(body.sessionToken);
    } else if (path === '/api/auth/logout' || (response.ok && path === '/api/account' && init?.method === 'DELETE')) {
      writeToken(null);
    }

    return response;
  };
}

if (isNativeApp) {
  installApiBridge();
  installKeyboardSettle();
  // Room for the notch and home bar (see .native-app in globals.css).
  document.documentElement.classList.add('native-app');
  // Tell Capgo this build started fine, so a live update that breaks the app gets rolled back.
  // Updates normally switch in the next time the app goes to the background. If the newest screens
  // finish downloading in the first few seconds after the app opens (a fresh install, or the first
  // open after an update ships), switch to them right away instead, before anyone is mid-task.
  const openedAt = Date.now();
  void import('@capgo/capacitor-updater')
    .then(({ CapacitorUpdater }) => {
      void CapacitorUpdater.notifyAppReady();
      void CapacitorUpdater.addListener('downloadComplete', ({ bundle }) => {
        if (Date.now() - openedAt > 15000) return;
        const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
        if (typing || !bundle?.id) return;
        void CapacitorUpdater.set({ id: bundle.id }).catch(() => {});
      });
    })
    .catch(() => {});
}
