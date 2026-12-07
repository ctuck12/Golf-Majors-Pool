import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

// "Contact us" entry points: the account menu and the Commissioner Hub. Every one opens the user's
// mail app addressed to support (mailto works on the web and in the iPhone app). A mail link can only
// carry plain text, so instead of a block of details the email ends with one line: the account's
// support reference ("Support ref: GMP-7KQ2X9"). The support agent looks it up to see the account,
// its leagues, picks and fees. Each tap also records what they were on (app version, device,
// screen) under that code. See app/lib/support-ref.ts and docs/support/AGENT.md.
export const SUPPORT_EMAIL = 'support@golfmajorspool.com';
const SUBJECT = 'Golf Majors Pool Help';

// Code version of the screens (the commit they were built from), set at build time.
const BUILD = process.env.NEXT_PUBLIC_BUILD ?? '';

// The installed iPhone app's version and build number, read once (it can't change while running).
let nativeVersion = '';
export function primeSupportInfo() {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('App') || nativeVersion) return;
  void import('@capacitor/app')
    .then(({ App }) => App.getInfo())
    .then((info) => { nativeVersion = `${info.version} (${info.build})`; })
    .catch(() => {});
}

function deviceLabel() {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;
  const ios = /(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/.exec(ua);
  const os = ios ? `iOS ${ios[1]}.${ios[2]}`
    : /Android (\d+(?:\.\d+)?)/.exec(ua)?.[0]
    ?? (/Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '');
  const model = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : '';
  if (Capacitor.isNativePlatform()) return [model, os].filter(Boolean).join(' · ');
  const browser = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return [browser, model, os].filter(Boolean).join(' · ');
}

// The signed-in account's support reference, fetched once per account and shared by every screen.
let cachedRef: { userId: string; code: string } | null = null;
let pendingRef: Promise<string | null> | null = null;

export function useSupportRef(userId: string | null | undefined) {
  const [code, setCode] = useState<string | null>(cachedRef && cachedRef.userId === userId ? cachedRef.code : null);
  useEffect(() => {
    if (!userId) return;
    if (cachedRef?.userId === userId) return;
    let live = true;
    pendingRef ??= fetch('/api/support/ref', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { code?: string } | null) => {
        if (data?.code) cachedRef = { userId, code: data.code };
        return data?.code ?? null;
      })
      .catch(() => null)
      .finally(() => { pendingRef = null; });
    void pendingRef.then((value) => { if (live && value) setCode(value); });
    return () => { live = false; };
  }, [userId]);
  if (!userId) return null;
  return cachedRef?.userId === userId ? cachedRef.code : code;
}

function appLabel() {
  const native = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  return native ? `iPhone app ${nativeVersion || '(version unknown)'}` : 'Website';
}

// Saves what they were on when they tapped Contact us (doesn't hold up opening the email).
export function reportSupportTap(screen: string) {
  void fetch('/api/support/ref', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app: appLabel(), device: deviceLabel(), screen, build: BUILD }),
  }).catch(() => {});
}

export function supportMailto(ref: string | null) {
  const body = ref ? ['', '', '', '', `Support ref: ${ref} (please keep this line)`].join('\r\n') : '';
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(SUBJECT)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;
}
