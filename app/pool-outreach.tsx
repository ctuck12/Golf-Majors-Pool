'use client';

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Bell, BookUser, Check, CheckCircle2, ChevronDown, Circle, MessageCircle } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { formatPhoneInput, normalizePhone } from './lib/phone';
import { primaryButton, secondaryButton } from './venmo-ui';

// Message Your Pool, the sending part. The commissioner can send the message one way or both:
//  - App notification: one tap reaches everyone with the iPhone app and notifications on. Apple
//    gives no read receipts, so "opened" means the member opened the app after it was sent.
//    Anyone it can't reach gets a Text button.
//  - Text message: a group text (one tap opens Messages with every number and the message), or one
//    by one (a "Next up" button walks through the list; progress is saved). Phones don't let an app
//    send texts by itself without a paid texting service, so the commissioner taps Send each time,
//    and "Texted" means they opened that text from here.
// Everything is tracked per tournament, so it can be done differently each week. Members who've
// already made their picks are shown as done and left out of every text and notification, and every
// text opened from here (the group text too) marks those members as texted, so the commissioner
// can see who's left.

export type OutreachMember = { id: string; name: string; phone: string | null; canPush: boolean; picked: boolean; textedAt: string | null; openedAt: string | null };
export type OutreachStatus = {
  tournamentId: string;
  pushConfigured: boolean;
  members: OutreachMember[];
  push: { sentAt: string; recipients: number } | null;
  groupTextedAt: string | null;
};
export type OutreachView = 'main' | 'group' | 'one' | 'notify';
export type TextMode = 'group' | 'one';

const GROUP_SIZE = 25;
const navy = '#173b63';
const link: CSSProperties = { background: 'none', border: 'none', padding: 0, color: '#2f5f96', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', textAlign: 'left', textDecoration: 'none' };
const listBox: CSSProperties = { border: '1px solid #e2e9ef', borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column' };
const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderTop: '1px solid #eef2f6' };
const smallButton = (filled: boolean): CSSProperties => ({
  textDecoration: 'none',
  background: filled ? navy : '#fff',
  color: filled ? '#fff' : navy,
  border: filled ? '1px solid transparent' : '1px solid #d7e0e8',
  borderRadius: 10,
  padding: '6px 12px',
  fontSize: 13,
  fontWeight: 800,
  cursor: 'pointer',
  flexShrink: 0,
  whiteSpace: 'nowrap',
});

function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// The Messages link. iPhone: one number is "sms:+1555…&body=", several are "sms:/open?addresses=a,b&body=".
// Android: "sms:a,b?body=".
export function smsLink(numbers: string[], body: string) {
  const text = encodeURIComponent(body);
  if (!isIos()) return `sms:${numbers.join(',')}?body=${text}`;
  return numbers.length === 1 ? `sms:${numbers[0]}&body=${text}` : `sms:/open?addresses=${numbers.join(',')}&body=${text}`;
}

export function shortTime(iso: string) {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, sameDay ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

// Even groups of at most 25 (60 → 20/20/20, not 25/25/10).
function splitGroups<T>(items: T[]) {
  const count = Math.ceil(items.length / GROUP_SIZE);
  const size = count ? Math.ceil(items.length / count) : 0;
  return Array.from({ length: count }, (_, i) => items.slice(i * size, (i + 1) * size));
}

// Who still needs the message (hasn't picked yet), and who has already picked.
// Each list is sorted A to Z.
function split(members: OutreachMember[]) {
  const sorted = [...members].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return { need: sorted.filter((m) => !m.picked), picked: sorted.filter((m) => m.picked) };
}

// Members who already made their picks: their own section under the ones who haven't, collapsed
// until tapped, and not shown at all until someone has picked. No one here can be messaged.
function PickedSection({ picked }: { picked: OutreachMember[] }) {
  const [open, setOpen] = useState(false);
  if (!picked.length) return null;
  return (
    <div style={listBox}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: '#f4fbf7', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}
      >
        <CheckCircle2 size={18} color="#1f7a4a" />
        <div style={{ flex: 1, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#1f7a4a', whiteSpace: 'nowrap' }}>{`ALREADY PICKED · ${picked.length}`}</div>
        <ChevronDown size={17} color="#1f7a4a" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
      </button>
      {open
        ? picked.map((m) => (
            <div key={m.id} style={{ ...row, padding: '9px 12px' }}>
              <CheckCircle2 size={18} color="#1f7a4a" />
              <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: '#3d4b58', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#1f7a4a' }}>Picked</span>
            </div>
          ))
        : null}
    </div>
  );
}

const sectionHead = (label: string, right?: ReactNode) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 12px', background: '#f7fafc', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#5b6b79' }}>
    <span>{label}</span>
    {right}
  </div>
);

// ── Data ─────────────────────────────────────────────────────────────────────

async function call(init: RequestInit & { tournamentId: string; body?: string }) {
  const res = init.method === 'POST'
    ? await fetch('/api/commissioner/outreach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: init.body })
    : await fetch(`/api/commissioner/outreach?tournament=${encodeURIComponent(init.tournamentId)}`, { cache: 'no-store' });
  const payload = (await res.json().catch(() => ({}))) as OutreachStatus & { error?: string };
  if (!res.ok) throw new Error(payload.error ?? 'Something went wrong. Try again.');
  return payload;
}

export function useOutreach(tournamentId: string) {
  const [status, setStatus] = useState<OutreachStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await call({ tournamentId });
      setStatus(next);
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  }, [tournamentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the status when the tournament changes
    void refresh();
    // Coming back from Messages (or after a while): pick up who has opened the notification since.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh, tournamentId]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      setStatus(await call({ method: 'POST', tournamentId, body: JSON.stringify({ tournamentId, ...body }) }));
      setError('');
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // A text was opened: show it as texted right away, and save it.
  const logText = (memberIds: (string | null)[]) => {
    const now = new Date().toISOString();
    setStatus((current) =>
      current
        ? {
            ...current,
            groupTextedAt: memberIds.includes(null) ? now : current.groupTextedAt,
            members: current.members.map((m) => (memberIds.includes(m.id) ? { ...m, textedAt: now } : m)),
          }
        : current,
    );
    void call({ method: 'POST', tournamentId, body: JSON.stringify({ tournamentId, action: 'text', memberIds }) }).then(setStatus).catch(() => {});
  };

  return {
    // Hide the last tournament's numbers while the new one loads.
    status: status?.tournamentId === tournamentId ? status : null,
    error,
    busy,
    refresh,
    sendPush: (title: string, body: string) => post({ action: 'push', title, body }),
    startOver: () => post({ action: 'clear' }),
    logText,
  };
}

export type Outreach = ReturnType<typeof useOutreach>;

// ── Pieces ───────────────────────────────────────────────────────────────────

function CardIcon({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div style={{ width: 28, height: 28, borderRadius: '50%', background: done ? '#1f7a4a' : '#e8f0f8', color: done ? '#fff' : navy, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      {done ? <Check size={16} strokeWidth={3} /> : children}
    </div>
  );
}

function TextLink({ member, message, onText, filled = false, label = 'Text' }: { member: OutreachMember; message: string; onText: (ids: string[]) => void; filled?: boolean; label?: string }) {
  if (!member.phone) return null;
  return (
    <a href={smsLink([member.phone], message)} onClick={() => onText([member.id])} style={smallButton(filled)}>
      {label}
    </a>
  );
}

async function pickFromContacts(): Promise<string | null> {
  const { Contacts } = await import('@capacitor-community/contacts');
  const { contact } = await Contacts.pickContact({ projection: { name: true, phones: true } });
  const phones = contact.phones ?? [];
  const best = phones.find((p) => p.type === 'mobile') ?? phones.find((p) => p.isPrimary) ?? phones[0];
  return best?.number ?? null;
}

// Type a missing number, or (iPhone app) pick it from contacts. Saved to the league for next time.
export function AddNumber<S>({ member, onSession, onSaved, onCancel }: { member: OutreachMember; onSession: (payload: S) => void; onSaved: () => void; onCancel: () => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Only in an iPhone app build that has the contacts plugin (older builds updated over the air don't).
  const canPick = typeof window !== 'undefined' && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Contacts');

  const save = async () => {
    let phone: string;
    try {
      phone = normalizePhone(value);
    } catch {
      setError('Enter a 10-digit mobile number.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/commissioner/member-phone', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phones: { [member.id]: phone } }) });
      const payload = (await res.json().catch(() => ({}))) as S & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? 'Unable to save that number.');
      onSession(payload);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    try {
      const number = await pickFromContacts();
      if (number) setValue(formatPhoneInput(number));
    } catch {
      // Cancelled, or contacts access is off.
    }
  };

  return (
    <div style={{ display: 'grid', gap: 6, width: '100%' }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(formatPhoneInput(e.target.value))}
          placeholder="Mobile number"
          type="tel"
          inputMode="tel"
          aria-label={`${member.name}'s mobile number`}
          style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', borderRadius: 10, border: '1px solid #d7e0e8', padding: '7px 9px', fontSize: 16 }}
        />
        {canPick ? (
          <button type="button" aria-label="Pick from contacts" onClick={() => void pick()} style={{ ...secondaryButton, padding: '6px 9px', display: 'grid', placeItems: 'center' }}>
            <BookUser size={17} />
          </button>
        ) : null}
        <button type="button" disabled={busy || !value.trim()} onClick={() => void save()} style={{ ...smallButton(true), opacity: busy || !value.trim() ? 0.55 : 1 }}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 12, color: error ? '#a61b1b' : '#6b7b88' }}>{error || (canPick ? 'Type it, or tap the book to pick from your contacts.' : 'Saved for next time.')}</span>
        <button type="button" onClick={onCancel} style={{ ...link, color: '#6b7b88', fontWeight: 700, fontSize: 12 }}>Cancel</button>
      </div>
    </div>
  );
}

function MissingRow<S>({ member, onSession, onSaved }: { member: OutreachMember; onSession: (payload: S) => void; onSaved: () => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div style={{ ...row, flexWrap: 'wrap' }}>
      <div style={{ width: 20, height: 20, borderRadius: '50%', border: '2px dashed #d9a441', boxSizing: 'border-box', flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0f1720' }}>{member.name}</div>
        <div style={{ fontSize: 12, color: '#8a5a00' }}>No number yet</div>
      </div>
      {adding ? null : (
        <button type="button" onClick={() => setAdding(true)} style={smallButton(false)}>Add number</button>
      )}
      {adding ? <AddNumber<S> member={member} onSession={onSession} onSaved={() => { setAdding(false); onSaved(); }} onCancel={() => setAdding(false)} /> : null}
    </div>
  );
}

// ── Main screen: the two cards ───────────────────────────────────────────────

export function OutreachCards({
  outreach,
  mode,
  onMode,
  onView,
  onSendPush,
}: {
  outreach: Outreach;
  mode: TextMode;
  onMode: (mode: TextMode) => void;
  onView: (view: OutreachView) => void;
  onSendPush: () => void;
}) {
  const { status, busy } = outreach;
  if (!status) {
    return <div style={{ fontSize: 13, color: '#6b7b88', padding: '8px 0' }}>{outreach.error || 'Loading…'}</div>;
  }
  const { need: members, picked } = split(status.members);
  const pushable = members.filter((m) => m.canPush);
  const unreachable = members.filter((m) => !m.canPush);
  const withPhone = members.filter((m) => m.phone);
  const texted = withPhone.filter((m) => m.textedAt).length;
  const left = withPhone.length - texted;
  const opened = members.filter((m) => m.canPush && m.openedAt).length;
  const sent = status.push;
  const allPicked = members.length === 0 && picked.length > 0;
  const textDone = allPicked || (withPhone.length > 0 && left === 0);

  return (
    <>
      <div style={{ fontSize: 13.5, color: '#0f1720', fontWeight: 800, marginBottom: -6 }}>Send it one way or both:</div>

      {/* Text message */}
      <div style={{ border: textDone ? '1.5px solid #cfe9db' : '1px solid #d7e0e8', background: textDone ? '#f4fbf7' : '#fff', borderRadius: 14, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CardIcon done={textDone}><MessageCircle size={15} /></CardIcon>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f1720' }}>Text message</div>
            <div style={{ fontSize: 12.5, color: textDone ? '#14532d' : '#5b6b79' }}>
              {allPicked
                ? 'Everyone has made their picks'
                : textDone
                  ? `All ${withPhone.length} who still need to pick have been texted`
                  : texted
                    ? `${texted} texted · ${left} left to text`
                    : `Not sent yet · ${withPhone.length} to text`}
            </div>
          </div>
        </div>
        <div role="group" aria-label="How to text" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', background: '#eef2f6', borderRadius: 11, padding: 3 }}>
          {(['group', 'one'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => onMode(m)}
              style={{ border: 'none', borderRadius: 9, padding: '8px 6px', background: mode === m ? '#fff' : 'transparent', boxShadow: mode === m ? '0 1px 3px rgba(0,0,0,0.12)' : 'none', fontSize: 13, fontWeight: 800, color: mode === m ? '#0f1720' : '#5b6b79', cursor: 'pointer' }}
            >
              {m === 'group' ? 'Group text' : 'One by one'}
            </button>
          ))}
        </div>
        <button type="button" disabled={allPicked} onClick={() => onView(mode)} style={{ ...primaryButton(allPicked), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
          <MessageCircle size={17} />
          {allPicked
            ? 'No one left to text'
            : mode === 'group'
              ? left ? `Open group text (${left})` : 'See who was texted'
              : texted && left
                ? `Keep texting (${left} left)`
                : left ? `Text one by one (${left})` : 'See who was texted'}
        </button>
        {picked.length ? (
          <div style={{ fontSize: 12, color: '#1f7a4a', fontWeight: 700, marginTop: -2 }}>
            <CheckCircle2 size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            {`${picked.length} already picked, so they're left out`}
          </div>
        ) : null}
      </div>
      {/* App notification */}
      <div style={{ border: sent ? '1.5px solid #cfe9db' : '1px solid #d7e0e8', background: sent ? '#f4fbf7' : '#fff', borderRadius: 14, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CardIcon done={!!sent}><Bell size={15} /></CardIcon>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f1720' }}>App notification</div>
            <div style={{ fontSize: 12.5, color: sent ? '#14532d' : '#5b6b79' }}>
              {sent
                ? `Sent ${shortTime(sent.sentAt)} · ${opened} of ${sent.recipients} opened`
                : pushable.length
                  ? `Not sent yet · ${pushable.length} can get it`
                  : 'No one has app notifications on yet'}
            </div>
          </div>
        </div>
        {!sent && pushable.length ? (
          <button type="button" disabled={busy} onClick={onSendPush} style={{ ...primaryButton(busy), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
            <Bell size={17} />
            {busy ? 'Sending…' : `Send notification (${pushable.length})`}
          </button>
        ) : null}
        {unreachable.length && (sent || pushable.length) ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff9eb', border: '1px solid #f3dfa8', borderRadius: 10, padding: '8px 10px' }}>
            <div style={{ flex: 1, fontSize: 12.5, color: '#6b4a00' }}>
              <b>{unreachable.length} {unreachable.length === 1 ? 'member' : 'members'}</b>{' '}can&apos;t get notifications
            </div>
            <button type="button" onClick={() => onView('notify')} style={link}>Text them</button>
          </div>
        ) : null}
        {sent ? (
          <button type="button" onClick={() => onView('notify')} style={link}>See who opened it</button>
        ) : pushable.length ? null : (
          <div style={{ fontSize: 12, color: '#6b7b88', lineHeight: 1.4 }}>Members get these once they use the iPhone app with notifications on. Text everyone for now.</div>
        )}
      </div>

    </>
  );
}

// ── Group text screen ────────────────────────────────────────────────────────

export function GroupTextView<S>({ outreach, message, onSession, onOneByOne }: { outreach: Outreach; message: string; onSession: (payload: S) => void; onOneByOne: () => void }) {
  const status = outreach.status;
  if (!status) return <div style={{ fontSize: 13, color: '#6b7b88' }}>{outreach.error || 'Loading…'}</div>;
  const { need, picked } = split(status.members);
  // The group is whoever still needs to pick and hasn't been texted yet.
  const texted = need.filter((m) => m.phone && m.textedAt);
  const withPhone = need.filter((m) => m.phone && !m.textedAt);
  const groups = splitGroups(withPhone);

  return (
    <>
      <div style={{ fontSize: 14, color: '#3d4b58', lineHeight: 1.5 }}>
        Opens Messages with {groups.length > 1 ? 'these members' : <>the <b>{withPhone.length} {withPhone.length === 1 ? 'member' : 'members'}</b> who still need to pick</>} added and the message filled in. You just tap <b>Send</b>.
      </div>
      {groups.length === 0 ? (
        texted.length ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f4fbf7', border: '1px solid #cfe9db', borderRadius: 14, padding: '12px 14px' }}>
            <CheckCircle2 size={22} color="#1f7a4a" />
            <div style={{ fontSize: 14, fontWeight: 800, color: '#14532d' }}>Everyone who still needs to pick has been texted.</div>
          </div>
        ) : need.length ? (
          <div style={{ fontSize: 13.5, color: '#6b7b88' }}>No one has a number yet. Add numbers below.</div>
        ) : (
          <div style={{ fontSize: 13.5, color: '#14532d', fontWeight: 700 }}>Everyone has made their picks.</div>
        )
      ) : (
        groups.map((group, i) => (
          <a
            key={i}
            href={smsLink(group.map((m) => m.phone!), message)}
            onClick={() => outreach.logText([null, ...group.map((m) => m.id)])}
            style={{ ...primaryButton(), padding: '14px 16px', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', boxSizing: 'border-box' }}
          >
            <MessageCircle size={19} />
            {groups.length === 1 ? `Open group text (${group.length})` : `Open group ${i + 1} of ${groups.length} (${group.length})`}
          </a>
        ))
      )}
      {groups.length > 1 ? (
        <div style={{ fontSize: 12.5, color: '#6b7b88', lineHeight: 1.4, marginTop: -6 }}>Big group texts get messy, so your pool is split into {groups.length} groups. Open each one and tap Send.</div>
      ) : null}
      {need.length ? (
        <div style={listBox}>
          {sectionHead(`STILL NEED TO PICK · ${need.length}`, texted.length ? <span style={{ letterSpacing: 0, fontWeight: 700, color: '#1f7a4a' }}>{`${texted.length} texted`}</span> : null)}
          {need.map((m) =>
            m.phone ? (
              <div key={m.id} style={{ ...row, padding: '9px 12px', background: m.textedAt ? '#f4fbf7' : '#fff' }}>
                {m.textedAt ? <CheckCircle2 size={18} color="#1f7a4a" /> : <Circle size={18} color="#c3cfda" strokeWidth={2.4} />}
                <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                <span style={{ fontSize: 12, fontWeight: 700, color: m.textedAt ? '#1f7a4a' : '#6b7b88', flexShrink: 0 }}>{m.textedAt ? `Texted ${shortTime(m.textedAt)}` : 'In the group text'}</span>
              </div>
            ) : (
              <MissingRow<S> key={m.id} member={m} onSession={onSession} onSaved={() => void outreach.refresh()} />
            ),
          )}
        </div>
      ) : null}
      <PickedSection picked={picked} />
      <div style={{ fontSize: 12, color: '#6b7b88', lineHeight: 1.4 }}>
        Replies go to the whole group. Want private texts instead? Use{' '}
        <button type="button" onClick={onOneByOne} style={{ ...link, fontSize: 12, fontWeight: 700 }}>Text one by one</button>.
      </div>
    </>
  );
}

// ── One-by-one screen ────────────────────────────────────────────────────────

export function OneByOneView<S>({ outreach, message, onSession }: { outreach: Outreach; message: string; onSession: (payload: S) => void }) {
  const status = outreach.status;
  if (!status) return <div style={{ fontSize: 13, color: '#6b7b88' }}>{outreach.error || 'Loading…'}</div>;
  const { need, picked } = split(status.members);
  const withPhone = need.filter((m) => m.phone);
  const done = withPhone.filter((m) => m.textedAt);
  const todo = withPhone.filter((m) => !m.textedAt);
  // Next up: the first one A to Z who hasn't been texted.
  const next = todo[0] ?? null;
  const pct = withPhone.length ? Math.round((done.length / withPhone.length) * 100) : 0;

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#0f1720' }}>{done.length} of {withPhone.length} texted</div>
          <div style={{ fontSize: 12.5, color: '#6b7b88' }}>Saved if you leave</div>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: '#e8eef4', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: '#1f7a4a', borderRadius: 999, transition: 'width 300ms ease' }} />
        </div>
      </div>
      {next ? (
        <>
          <a
            href={smsLink([next.phone!], message)}
            onClick={() => outreach.logText([next.id])}
            style={{ textDecoration: 'none', background: navy, color: '#fff', borderRadius: 14, padding: '13px 16px', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#c4d6ea' }}>NEXT UP</div>
              <div style={{ fontSize: 16, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Text {next.name}</div>
            </div>
            <MessageCircle size={22} />
          </a>
          <div style={{ fontSize: 12.5, color: '#6b7b88', lineHeight: 1.4, marginTop: -4 }}>
            Opens Messages to {firstName(next.name)} with the message filled in. Tap Send, come back, and the next one is ready.
          </div>
        </>
      ) : withPhone.length ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f4fbf7', border: '1px solid #cfe9db', borderRadius: 14, padding: '12px 14px' }}>
          <CheckCircle2 size={22} color="#1f7a4a" />
          <div style={{ fontSize: 14, fontWeight: 800, color: '#14532d' }}>Everyone who still needs to pick has been texted.</div>
        </div>
      ) : need.length ? (
        <div style={{ fontSize: 13.5, color: '#6b7b88' }}>No one has a number yet. Add numbers below.</div>
      ) : (
        <div style={{ fontSize: 13.5, color: '#14532d', fontWeight: 700 }}>Everyone has made their picks.</div>
      )}
      {need.length ? (
      <div style={listBox}>
        {sectionHead(`STILL NEED TO PICK · ${need.length}`)}
        {need.map((m) => {
          const isNext = next?.id === m.id;
          return m.phone ? (
            <div key={m.id} style={{ ...row, background: m.textedAt ? '#f4fbf7' : isNext ? '#eef4fb' : '#fff' }}>
              {m.textedAt ? <CheckCircle2 size={20} color="#1f7a4a" /> : <Circle size={20} color={isNext ? navy : '#c3cfda'} strokeWidth={2.4} />}
              <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: isNext ? 800 : 700, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
              {m.textedAt ? (
                <a href={smsLink([m.phone], message)} onClick={() => outreach.logText([m.id])} style={{ fontSize: 12, color: '#1f7a4a', fontWeight: 700, textDecoration: 'none', flexShrink: 0 }}>
                  Texted {shortTime(m.textedAt)}
                </a>
              ) : (
                <TextLink member={m} message={message} onText={outreach.logText} filled={isNext} />
              )}
            </div>
          ) : (
            <MissingRow<S> key={m.id} member={m} onSession={onSession} onSaved={() => void outreach.refresh()} />
          );
        })}
      </div>
      ) : null}
      <PickedSection picked={picked} />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {done.length ? (
          <button
            type="button"
            disabled={outreach.busy}
            onClick={() => {
              if (window.confirm('Start over? Everyone goes back to not texted for this tournament.')) void outreach.startOver();
            }}
            style={{ ...link, fontSize: 13, fontWeight: 700, color: '#6b7b88' }}
          >
            Start over
          </button>
        ) : null}
      </div>
    </>
  );
}

// ── Notification screen ──────────────────────────────────────────────────────

export function NotifyView({
  outreach,
  message,
  preview,
  onSendPush,
}: {
  outreach: Outreach;
  message: string;
  preview: { title: string; body: string };
  onSendPush: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const status = outreach.status;
  if (!status) return <div style={{ fontSize: 13, color: '#6b7b88' }}>{outreach.error || 'Loading…'}</div>;
  const sent = status.push;
  const { need, picked } = split(status.members);
  const pushable = need.filter((m) => m.canPush);
  const unreachable = need.filter((m) => !m.canPush);
  const opened = pushable.filter((m) => m.openedAt).sort((a, b) => a.openedAt!.localeCompare(b.openedAt!));
  const notOpened = pushable.filter((m) => !m.openedAt);
  // A to Z, like every list here.
  const list = pushable;
  const LIMIT = 8;
  const shown = showAll ? list : list.slice(0, LIMIT);

  return (
    <>
      <div style={{ border: '1px solid #e2e9ef', borderRadius: 14, padding: '11px 13px', background: '#f7fafc', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/apple-touch-icon.png" alt="" width={34} height={34} style={{ borderRadius: 8, flexShrink: 0, background: navy }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#0f1720' }}>{preview.title}</div>
          <div style={{ fontSize: 12.5, color: '#3d4b58', lineHeight: 1.4 }}>{preview.body}</div>
        </div>
      </div>
      {sent ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f4fbf7', border: '1px solid #cfe9db', borderRadius: 12, padding: '9px 12px' }}>
          <Check size={18} color="#1f7a4a" strokeWidth={2.6} />
          <div style={{ flex: 1, fontSize: 13, color: '#14532d' }}>
            <b>Sent to {sent.recipients} {sent.recipients === 1 ? 'member' : 'members'}</b> · {shortTime(sent.sentAt)}
          </div>
          <button
            type="button"
            disabled={outreach.busy}
            onClick={() => {
              if (window.confirm(`Send the notification again to ${pushable.length} ${pushable.length === 1 ? 'member' : 'members'}?`)) onSendPush();
            }}
            style={link}
          >
            {outreach.busy ? 'Sending…' : 'Send again'}
          </button>
        </div>
      ) : pushable.length ? (
        <button type="button" disabled={outreach.busy} onClick={onSendPush} style={{ ...primaryButton(outreach.busy), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
          <Bell size={17} />
          {outreach.busy ? 'Sending…' : `Send notification (${pushable.length})`}
        </button>
      ) : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {[
          { n: sent ? opened.length : 0, label: 'Opened', color: '#1f7a4a', warn: false },
          { n: sent ? notOpened.length : pushable.length, label: sent ? 'Not yet' : 'Will get it', color: navy, warn: false },
          { n: unreachable.length, label: "Can't reach", color: '#8a5a00', warn: unreachable.length > 0 },
        ].map((tile) => (
          <div key={tile.label} style={{ border: tile.warn ? '1.5px solid #e9b949' : '1px solid #e2e9ef', background: tile.warn ? '#fff9eb' : '#fff', borderRadius: 12, padding: '9px 8px', textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 900, color: tile.color }}>{tile.n}</div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: tile.warn ? '#6b4a00' : '#5b6b79' }}>{tile.label}</div>
          </div>
        ))}
      </div>
      {unreachable.length ? (
        <div style={listBox}>
          <div style={{ padding: '9px 12px', background: '#fff9eb', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#6b4a00' }}>CAN&apos;T GET NOTIFICATIONS · TEXT THEM</div>
          {unreachable.map((m) => (
            <div key={m.id} style={{ ...row, borderTop: '1px solid #f3e6c4' }}>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f1720' }}>{m.name}</div>
                <div style={{ fontSize: 12, color: m.textedAt ? '#1f7a4a' : '#6b7b88' }}>
                  {m.textedAt ? `Texted ${shortTime(m.textedAt)}` : m.phone ? 'No app, or notifications off' : 'No number yet'}
                </div>
              </div>
              {m.textedAt ? (
                <CheckCircle2 size={20} color="#1f7a4a" />
              ) : m.phone ? (
                <TextLink member={m} message={message} onText={outreach.logText} filled />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {sent && shown.length ? (
        <div style={listBox}>
          {shown.map((m, i) => (
            <div key={m.id} style={{ ...row, padding: '9px 12px', borderTop: i ? row.borderTop : 'none' }}>
              <div style={{ width: 9, height: 9, borderRadius: '50%', boxSizing: 'border-box', ...(m.openedAt ? { background: '#1f7a4a' } : { border: '2px solid #8fa3b5' }) }} />
              <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
              {m.openedAt ? (
                <div style={{ fontSize: 12, color: '#1f7a4a', fontWeight: 700 }}>Opened {shortTime(m.openedAt)}</div>
              ) : m.textedAt ? (
                <div style={{ fontSize: 12, color: '#1f7a4a', fontWeight: 700 }}>Texted {shortTime(m.textedAt)}</div>
              ) : m.phone ? (
                <a href={smsLink([m.phone], message)} onClick={() => outreach.logText([m.id])} style={{ ...link, textDecoration: 'none' }}>Not opened · Text</a>
              ) : (
                <div style={{ fontSize: 12, color: '#6b7b88' }}>Not opened</div>
              )}
            </div>
          ))}
        </div>
      ) : null}
      {sent && list.length > LIMIT && !showAll ? (
        <button type="button" onClick={() => setShowAll(true)} style={{ ...link, fontSize: 13 }}>Show all {list.length}</button>
      ) : null}
      <PickedSection picked={picked} />
      <div style={{ fontSize: 12, color: '#6b7b88', lineHeight: 1.4 }}>
        &quot;Opened&quot; means they opened the app after you sent it. Phones don&apos;t report whether a notification was read.
      </div>
    </>
  );
}
