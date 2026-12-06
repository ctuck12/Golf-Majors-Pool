import { Capacitor } from '@capacitor/core';

// "Contact us" entry points: the account menu and the Commissioner Hub. Every one opens the user's
// mail app addressed to support (mailto works on the web and in the iPhone app). A mail link can't
// attach a file, so the details support needs (account, league, app version, device) go in a short
// block at the bottom of the email, under the space where they type. The support agent reads it to
// find their account (docs/support/AGENT.md).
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

export type SupportContext = {
  email?: string | null;
  name?: string | null;
  leagueName?: string | null;
  joinCode?: string | null;
  role?: string | null;
  screen?: string | null;
};

export function supportMailto(ctx: SupportContext = {}) {
  const native = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  const app = native ? `iPhone app ${nativeVersion || '(version unknown)'}` : 'Website';
  // Mail links carry plain text only (no colours or real borders), so the block is drawn with
  // heavy rule lines and icons to read as a card in any mail app.
  const rule = '━━━━━━━━━━━━━━━━━━━━━━';
  const device = deviceLabel();
  const lines = [
    `👤 Account: ${ctx.email ? `${ctx.email}${ctx.name ? ` (${ctx.name})` : ''}` : 'not signed in'}`,
    ctx.leagueName ? `🏆 League: ${ctx.leagueName}${ctx.joinCode ? ` (${ctx.joinCode})` : ''}${ctx.role ? ` · ${ctx.role === 'commissioner' ? 'Commissioner' : 'Member'}` : ''}` : null,
    `📱 App: ${app}${BUILD ? ` · build ${BUILD}` : ''}`,
    device ? `⚙️ Device: ${device}` : null,
    ctx.screen ? `📍 Screen: ${ctx.screen}` : null,
  ].filter(Boolean);
  const body = [
    '', '', '', '',
    rule,
    '⛳ GOLF MAJORS POOL · YOUR DETAILS',
    'Please keep this box. It helps us find your account fast.',
    '',
    ...lines,
    rule,
  ].join('\r\n');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body)}`;
}
