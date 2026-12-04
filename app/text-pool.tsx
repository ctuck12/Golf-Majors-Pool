'use client';

import { useState } from 'react';
import { BookUser, MessageCircle } from 'lucide-react';
import { formatPhone, formatPhoneInput, normalizePhone } from './lib/phone';
import { Capacitor } from '@capacitor/core';
import { primaryButton, secondaryButton } from './venmo-ui';

// "Text everyone": one tap opens Messages with every member's number and the message filled in,
// so the commissioner taps Send once. (No phone lets an app send separate texts by itself; that
// takes a paid texting service.) Group texts get unwieldy past ~25 people, so bigger pools are
// split into a few groups, one tap each.
//
// Members add their own number when they sign up. For anyone missing one, the commissioner can type
// it in or pick it from their contacts (iPhone app), and it's saved for next time.

export type TextableMember = { id: string; name: string; phone: string | null };

const GROUP_SIZE = 25;

function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// The Messages link: iPhone takes several recipients as "open?addresses=a,b"; Android as "a,b".
export function smsLink(numbers: string[], body: string) {
  const text = encodeURIComponent(body);
  return isIos() ? `sms:/open?addresses=${numbers.join(',')}&body=${text}` : `sms:${numbers.join(',')}?body=${text}`;
}

async function pickFromContacts(): Promise<string | null> {
  const { Contacts } = await import('@capacitor-community/contacts');
  const { contact } = await Contacts.pickContact({ projection: { name: true, phones: true } });
  const phones = contact.phones ?? [];
  const best = phones.find((p) => p.type === 'mobile') ?? phones.find((p) => p.isPrimary) ?? phones[0];
  return best?.number ?? null;
}

export function TextPoolSection<T>({
  members,
  message,
  onSession,
}: {
  members: TextableMember[];
  message: string;
  onSession: (payload: T) => void;
}) {
  const withPhone = members.filter((m) => m.phone);
  const missing = members.filter((m) => !m.phone);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Only in an iPhone app build that has the contacts plugin (older builds updated over the air don't).
  const canPick = typeof window !== 'undefined' && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Contacts');

  const groups: TextableMember[][] = [];
  const count = Math.ceil(withPhone.length / GROUP_SIZE);
  for (let i = 0; i < count; i++) {
    // Even groups (60 → 20/20/20, not 25/25/10).
    const size = Math.ceil(withPhone.length / count);
    groups.push(withPhone.slice(i * size, (i + 1) * size));
  }

  const save = async () => {
    setError('');
    const phones: Record<string, string> = {};
    try {
      for (const [id, value] of Object.entries(drafts)) {
        if (!value.trim()) continue;
        const name = members.find((m) => m.id === id)?.name ?? 'that member';
        try {
          phones[id] = normalizePhone(value);
        } catch {
          throw new Error(`Check the number for ${name}.`);
        }
      }
    } catch (err) {
      setError((err as Error).message);
      return;
    }
    if (!Object.keys(phones).length) return;
    setBusy(true);
    try {
      const res = await fetch('/api/commissioner/member-phone', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phones }) });
      const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? 'Unable to save those numbers.');
      onSession(payload);
      setDrafts({});
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pick = async (id: string) => {
    setError('');
    try {
      const number = await pickFromContacts();
      if (number) setDrafts((d) => ({ ...d, [id]: formatPhoneInput(number) }));
    } catch {
      // Cancelled, or contacts access was turned off.
    }
  };

  return (
    <div style={{ background: '#f4f8fb', border: '1px solid #e2e9ef', borderRadius: 14, padding: 12, display: 'grid', gap: 10 }}>
      <div style={{ fontSize: 13.5, color: '#3d4b58', lineHeight: 1.45 }}>
        <b>Text your pool:</b> one tap opens Messages with everyone&apos;s number and this message filled in. Just tap Send.
      </div>
      {groups.length === 0 ? (
        <div style={{ fontSize: 13, color: '#6b7b88' }}>No one has a number yet.</div>
      ) : (
        groups.map((group, i) => (
          <a
            key={i}
            href={smsLink(group.map((m) => m.phone!), message)}
            style={{ ...primaryButton(), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, textDecoration: 'none', boxSizing: 'border-box' }}
          >
            <MessageCircle size={17} />
            {groups.length === 1 ? `Text everyone (${group.length})` : `Text group ${i + 1} of ${groups.length} (${group.length})`}
          </a>
        ))
      )}
      {groups.length > 1 ? (
        <div style={{ fontSize: 12.5, color: '#6b7b88', lineHeight: 1.4 }}>Big group texts get messy, so your pool is split into {groups.length} groups. Tap each one, then Send.</div>
      ) : null}
      {missing.length ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" onClick={() => setOpen((o) => !o)} style={{ background: 'none', border: 'none', padding: 0, color: '#2f5f96', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', textAlign: 'left' }}>
            {missing.length} {missing.length === 1 ? 'member has' : 'members have'} no number yet {open ? '▴' : '▾'}
          </button>
          {open ? (
            <>
              {missing.map((m) => (
                <div key={m.id} style={{ display: 'grid', gridTemplateColumns: canPick ? '1fr 132px auto' : '1fr 140px', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                  <input
                    value={drafts[m.id] ?? ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [m.id]: formatPhoneInput(e.target.value) }))}
                    placeholder="Mobile number"
                    type="tel"
                    inputMode="tel"
                    aria-label={`${m.name}'s mobile number`}
                    style={{ width: '100%', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #d7e0e8', padding: '8px 9px', fontSize: 16 }}
                  />
                  {canPick ? (
                    <button type="button" aria-label={`Pick ${m.name} from contacts`} onClick={() => void pick(m.id)} style={{ ...secondaryButton, padding: 8, display: 'grid', placeItems: 'center' }}>
                      <BookUser size={17} />
                    </button>
                  ) : null}
                </div>
              ))}
              {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
              <button type="button" disabled={busy || !Object.values(drafts).some((v) => v.trim())} onClick={() => void save()} style={{ ...secondaryButton, opacity: busy || !Object.values(drafts).some((v) => v.trim()) ? 0.55 : 1 }}>
                {busy ? 'Saving…' : 'Save numbers'}
              </button>
              <div style={{ fontSize: 12, color: '#6b7b88', lineHeight: 1.4 }}>
                Saved for next time. Members are also asked for their number the next time they open the app.
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      {withPhone.length ? (
        <details style={{ fontSize: 12.5, color: '#6b7b88' }}>
          <summary style={{ cursor: 'pointer' }}>Who gets it</summary>
          <div style={{ marginTop: 6, display: 'grid', gap: 2 }}>
            {withPhone.map((m) => <div key={m.id}>{m.name} · {formatPhone(m.phone)}</div>)}
          </div>
        </details>
      ) : null}
    </div>
  );
}
