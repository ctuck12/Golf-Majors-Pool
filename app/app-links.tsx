'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';

// "Take me to the pick list": from the link in a pool text (golfmajorspool.com/download or /picks,
// which open the iPhone app through Universal Links, or ?open=picks on the website) or from a
// notification. The request is saved until someone is signed in, so a member who has to log in
// first still lands on the pick list right after. It expires after a day.

const KEY = 'gmp-pending-open';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
export type PendingOpen = 'picks';

export function savePendingOpen(target: PendingOpen) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ target, at: Date.now() }));
  } catch {
    // Private mode: it still works this time through the page state.
  }
}

export function takePendingOpen(): PendingOpen | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    window.localStorage.removeItem(KEY);
    const saved = JSON.parse(raw) as { target?: string; at?: number };
    if (saved.target !== 'picks' || !saved.at || Date.now() - saved.at > MAX_AGE_MS) return null;
    return 'picks';
  } catch {
    return null;
  }
}

function targetOf(url: string): PendingOpen | null {
  try {
    const parsed = new URL(url);
    if (parsed.searchParams.get('open') === 'picks') return 'picks';
    return /^\/(download|picks)(\/|$)/.test(parsed.pathname) ? 'picks' : null;
  } catch {
    return null;
  }
}

// Watches for those links and calls onOpen (which opens the pick list once signed in).
export function useAppLinks(onOpen: (target: PendingOpen) => void) {
  useEffect(() => {
    // Website: ?open=picks (from /download or /picks). Cleared from the address bar.
    const fromPage = targetOf(window.location.href);
    if (fromPage) {
      savePendingOpen(fromPage);
      const clean = new URL(window.location.href);
      clean.searchParams.delete('open');
      window.history.replaceState(window.history.state, '', clean.toString());
      onOpen(fromPage);
    }
    // iPhone app: a Universal Link opened it (cold start), or came in while it was running.
    // Builds made before the App plugin was added don't have it, and skip this.
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('App')) return;
    let remove: (() => void) | undefined;
    let cancelled = false;
    void import('@capacitor/app').then(async ({ App }) => {
      const handle = (url: string | undefined) => {
        const target = url ? targetOf(url) : null;
        if (!target) return;
        savePendingOpen(target);
        onOpen(target);
      };
      const launch = await App.getLaunchUrl().catch(() => undefined);
      if (cancelled) return;
      handle(launch?.url);
      const listener = await App.addListener('appUrlOpen', (event) => handle(event.url));
      if (cancelled) void listener.remove();
      else remove = () => void listener.remove();
    }).catch(() => {});
    return () => {
      cancelled = true;
      remove?.();
    };
    // onOpen is a stable page setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
