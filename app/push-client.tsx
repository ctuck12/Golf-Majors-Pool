'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bell, X } from 'lucide-react';
import { GmpBadge } from './gmp-badge';
import { PushNotifications } from '@capacitor/push-notifications';
import { isNativeApp } from './native-bridge';

// Push notifications in the iPhone app: register the device with Apple once the member has said
// yes, send the token to the server, and open the right tab when a notification is tapped.

const TOKEN_KEY = 'gmp-push-token';
const DISMISSED_KEY = 'gmp-push-prompt-dismissed';
// Set once this device has shown the automatic "Stay in the loop" sheet (whatever the answer).
const ASKED_KEY = 'gmp-push-asked';
let listenersAdded = false;
let lastOpenedPing = 0;

// Tells the server this member opened the app, so the commissioner's "who opened it" list updates.
function reportOpened(force = false) {
  if (!force && Date.now() - lastOpenedPing < 5 * 60 * 1000) return;
  lastOpenedPing = Date.now();
  let timeZone = '';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    // Unknown: reminders use Central time.
  }
  void fetch('/api/push/opened', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ timeZone }) }).catch(() => {});
}

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function sendToken(token: string) {
  storage()?.setItem(TOKEN_KEY, token);
  await fetch('/api/push/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, platform: 'ios' }) }).catch(() => {});
}

function addListeners(onOpenTab: (tab: string, open?: string) => void) {
  if (listenersAdded) return;
  listenersAdded = true;
  void PushNotifications.addListener('registration', (t) => void sendToken(t.value));
  void PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const data = action.notification.data as { tab?: string; open?: string; sendId?: string } | undefined;
    if (data?.sendId) reportOpened(true);
    if (data?.tab) onOpenTab(data.tab, data.open);
  });
}

// Signed in, in the app: if notifications are already allowed, (re)register so the server has
// this device's current token.
export function usePushRegistration(signedInUserId: string | null, onOpenTab: (tab: string, open?: string) => void) {
  useEffect(() => {
    if (!isNativeApp || !signedInUserId) return;
    addListeners(onOpenTab);
    void PushNotifications.checkPermissions()
      .then((status) => (status.receive === 'granted' ? PushNotifications.register() : undefined))
      .catch(() => {});
    reportOpened(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') reportOpened();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // onOpenTab is a stable page setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInUserId]);
}

// On sign-out: this device stops getting the signed-out member's notifications.
export async function unregisterPushToken() {
  if (!isNativeApp) return;
  const token = storage()?.getItem(TOKEN_KEY);
  if (!token) return;
  await fetch('/api/push/register', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }).catch(() => {});
}

// The automatic ask: the first time a confirmed member is in the app and Apple hasn't asked yet,
// a sheet explains notifications and its button shows Apple's prompt. While it's undecided the
// welcome card and tips wait (page.tsx), so only one thing pops up at a time.
type AskState = 'checking' | 'pending' | 'done';
let askState: AskState = 'checking';
let askUser: string | null = null;
const askListeners = new Set<() => void>();
function setAsk(next: AskState) {
  askState = next;
  askListeners.forEach((l) => l());
}
function subscribeAsk(l: () => void) {
  askListeners.add(l);
  return () => askListeners.delete(l);
}

export function usePushAskPending(confirmedUserId: string | null) {
  useEffect(() => {
    if (!isNativeApp) return;
    if (!confirmedUserId) {
      askUser = null;
      setAsk('checking');
      return;
    }
    if (askUser === confirmedUserId && askState !== 'checking') return;
    askUser = confirmedUserId;
    if (storage()?.getItem(ASKED_KEY)) {
      setAsk('done');
      return;
    }
    setAsk('checking');
    void PushNotifications.checkPermissions()
      .then((status) => setAsk(status.receive === 'prompt' || status.receive === 'prompt-with-rationale' ? 'pending' : 'done'))
      .catch(() => setAsk('done'));
  }, [confirmedUserId]);
  const state = useSyncExternalStore(subscribeAsk, () => askState, () => 'done' as AskState);
  return isNativeApp && !!confirmedUserId && state !== 'done';
}

function finishAsk() {
  storage()?.setItem(ASKED_KEY, '1');
  setAsk('done');
}

// The "Stay in the loop" sheet (see usePushAskPending). Rendered once at the top of the page so
// it shows whichever screen the member lands on.
export function PushAskSheet({ onOpenTab }: { onOpenTab: (tab: string, open?: string) => void }) {
  const ask = useSyncExternalStore(subscribeAsk, () => askState, () => 'done' as AskState);
  if (!isNativeApp || ask !== 'pending') return null;
    const allow = async () => {
      addListeners(onOpenTab);
      try {
        const status = await PushNotifications.requestPermissions();
        if (status.receive === 'granted') await PushNotifications.register();
      } catch {
        // Not available on this build.
      }
      finishAsk();
    };
    return (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(9,20,34,0.55)', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)', zIndex: 3002, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: '16px 16px calc(16px + env(safe-area-inset-bottom))' }}>
        <div role="dialog" aria-label="Notifications" style={{ width: 'min(420px, 100%)', background: '#fff', borderRadius: 22, boxShadow: '0 24px 60px rgba(9,34,51,0.35)', overflow: 'hidden' }}>
          <div style={{ background: 'linear-gradient(135deg, #173b63 0%, #2f5f96 100%)', color: '#fff', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,0.16)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <Bell size={21} />
            </div>
            <div style={{ fontSize: 21, fontWeight: 900, lineHeight: 1.2 }}>Stay in the loop</div>
            <GmpBadge height={36} style={{ marginLeft: 'auto', marginTop: -4, marginBottom: -4 }} />
          </div>
          <div style={{ padding: 16, display: 'grid', gap: 12 }}>
            <div style={{ fontSize: 14.5, color: '#3d4d5b', lineHeight: 1.45 }}>
              Get an alert when picks open and lock, when your golfer takes the lead, and when you get paid.
            </div>
            <button type="button" onClick={() => void allow()} style={{ border: 'none', borderRadius: 14, padding: '13px 16px', background: '#173b63', color: '#fff', fontWeight: 800, fontSize: 15.5, cursor: 'pointer' }}>
              Turn on notifications
            </button>
            <button type="button" onClick={finishAsk} style={{ background: 'none', border: 'none', padding: 2, color: '#2f5f96', fontWeight: 800, fontSize: 13.5, cursor: 'pointer' }}>
              Not now
            </button>
          </div>
        </div>
      </div>
    );
  }

// A small card asking to turn notifications on (Apple's permission prompt shows only after a tap
// here, so the member knows what it's for). Hidden once answered or dismissed.
export function PushPrompt({ compact, marginTop, onOpenTab }: { compact: boolean; marginTop: number; onOpenTab: (tab: string, open?: string) => void }) {
  const [show, setShow] = useState(false);
  const ask = useSyncExternalStore(subscribeAsk, () => askState, () => 'done' as AskState);
  useEffect(() => {
    if (!isNativeApp || ask !== 'done' || storage()?.getItem(DISMISSED_KEY)) return;
    let cancelled = false;
    void PushNotifications.checkPermissions()
      .then((status) => {
        if (!cancelled && (status.receive === 'prompt' || status.receive === 'prompt-with-rationale')) setShow(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ask]);

  if (!show) return null;

  const dismiss = () => {
    storage()?.setItem(DISMISSED_KEY, '1');
    setShow(false);
  };
  const turnOn = async () => {
    addListeners(onOpenTab);
    try {
      const status = await PushNotifications.requestPermissions();
      if (status.receive === 'granted') await PushNotifications.register();
    } catch {
      // Not available on this build.
    }
    dismiss();
  };

  return (
    <div style={{ marginTop, borderRadius: 16, background: '#fff', border: '1px solid #dce6ee', boxShadow: '0 10px 24px rgba(9,34,51,0.06)', padding: compact ? '11px 12px' : '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: '#173b63', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <Bell size={18} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14.5, fontWeight: 900, color: '#0f1720' }}>Turn on notifications</div>
        <div style={{ fontSize: 12.5, color: '#5b6b79', lineHeight: 1.4 }}>Know when picks open and lock, when your golfer takes the lead, and when you get paid.</div>
      </div>
      <button type="button" onClick={() => void turnOn()} style={{ border: 'none', borderRadius: 10, padding: '8px 12px', background: '#173b63', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer', flexShrink: 0 }}>Turn on</button>
      <button type="button" aria-label="Not now" onClick={dismiss} style={{ border: 'none', background: 'none', padding: 4, cursor: 'pointer', color: '#8a99a6', flexShrink: 0 }}><X size={16} /></button>
    </div>
  );
}
