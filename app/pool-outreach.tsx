'use client';

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { BookUser, Check, CheckCircle2, ChevronDown, Circle, MessageCircle } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { formatPhoneInput, normalizePhone } from './lib/phone';
import { withUserLine } from './lib/pool-message';
import { primaryButton, secondaryButton, useModalAccent } from './venmo-ui';

// Message Your Pool, the sending part, by text. (Members already get an automatic app notification
// when picks open; a commissioner's own notification to everyone is Pool Announcement.)
//  - Text message: a group text (one tap opens Messages with every number and the message), or one
//    by one (a "Next up" button walks through the list; progress is saved). Phones don't let an app
//    send texts by itself without a paid texting service, so the commissioner taps Send each time,
//    and "Texted" means they opened that text from here.
// Everything is tracked per tournament, so it can be done differently each week. Members who've
// already made their picks are shown as done and left out of every text and notification, and every
// text opened from here (the group text too) marks those members as texted, so the commissioner
// can see who's left.

export type OutreachMember = { id: string; name: string; email?: string; phone: string | null; canPush: boolean; picked: boolean; textedAt: string | null; openedAt: string | null };
// Which text: 'open' (picks are open) or 'last-call' (picks lock soon). Each is tracked on its own.
export type OutreachKind = 'open' | 'last-call';
export type OutreachStatus = {
  tournamentId: string;
  kind?: OutreachKind;
  pushConfigured: boolean;
  members: OutreachMember[];
  push: { sentAt: string; recipients: number } | null;
  groupTextedAt: string | null;
};
export type OutreachView = 'main' | 'group' | 'one';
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

async function call(init: RequestInit & { tournamentId: string; kind: OutreachKind; body?: string }) {
  const res = init.method === 'POST'
    ? await fetch('/api/commissioner/outreach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: init.body })
    : await fetch(`/api/commissioner/outreach?tournament=${encodeURIComponent(init.tournamentId)}&kind=${init.kind}`, { cache: 'no-store' });
  const payload = (await res.json().catch(() => ({}))) as OutreachStatus & { error?: string };
  if (!res.ok) throw new Error(payload.error ?? 'Something went wrong. Try again.');
  return payload;
}

export function useOutreach(tournamentId: string, kind: OutreachKind = 'open') {
  const [status, setStatus] = useState<OutreachStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      // One quiet retry: a single dropped request (a weak signal, a server hiccup) shouldn't show an error.
      const next = await call({ tournamentId, kind }).catch(async () => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        return call({ tournamentId, kind });
      });
      setStatus(next);
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  }, [tournamentId, kind]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the status when the tournament changes
    void refresh();
    // Coming back from Messages (or after a while): pick up who has opened the notification since.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      setStatus(await call({ method: 'POST', tournamentId, kind, body: JSON.stringify({ tournamentId, kind, ...body }) }));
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
    void call({ method: 'POST', tournamentId, kind, body: JSON.stringify({ tournamentId, kind, action: 'text', memberIds }) }).then(setStatus).catch(() => {});
  };

  return {
    // Hide the last tournament's numbers while the new one loads.
    status: status?.tournamentId === tournamentId && (status.kind ?? 'open') === kind ? status : null,
    error,
    busy,
    refresh,
    sendPush: (title: string, body: string) => post({ action: 'push', title, body }),
    startOver: () => post({ action: 'clear' }),
    // Marked texted by mistake (opened Messages but never sent): back to not texted.
    undoText: (memberIds: string[]) => {
      setStatus((current) => (current ? { ...current, members: current.members.map((m) => (memberIds.includes(m.id) ? { ...m, textedAt: null } : m)) } : current));
      void call({ method: 'POST', tournamentId, kind, body: JSON.stringify({ tournamentId, kind, action: 'undo', memberIds }) }).then(setStatus).catch(() => {});
    },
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

// "Texted 8:14 AM", with Undo in case the text was opened but never sent.
function TextedMark({ member, onUndo }: { member: OutreachMember; onUndo: (ids: string[]) => void }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
      <span style={{ fontSize: 12, color: '#1f7a4a', fontWeight: 700 }}>{`Texted ${shortTime(member.textedAt!)}`}</span>
      <button type="button" onClick={() => { if (window.confirm(`Undo the text to ${member.name}? Use this if you never actually sent it. They'll show as not texted again.`)) onUndo([member.id]); }} style={{ ...link, fontSize: 12, color: '#6b7b88', fontWeight: 700 }}>Undo</button>
    </span>
  );
}

function TextLink({ member, message, onText, filled = false, label = 'Text' }: { member: OutreachMember; message: string; onText: (ids: string[]) => void; filled?: boolean; label?: string }) {
  if (!member.phone) return null;
  return (
    <a href={smsLink([member.phone], withUserLine(message, member.email))} onClick={() => onText([member.id])} style={smallButton(filled)}>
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
  const accent = useModalAccent();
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
        <button type="button" disabled={busy || !value.trim()} onClick={() => void save()} style={{ ...smallButton(true), background: accent, opacity: busy || !value.trim() ? 0.55 : 1 }}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 12, color: error ? '#a61b1b' : '#6b7b88' }}>{error || (canPick ? 'Type it, or tap the book to pick from your contacts.' : 'Saved to their account.')}</span>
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

// ── Main screen: the text card ────────────────────────────────────────────────

export function OutreachCards({
  outreach,
  mode,
  onMode,
  onView,
}: {
  outreach: Outreach;
  mode: TextMode;
  onMode: (mode: TextMode) => void;
  onView: (view: OutreachView) => void;
}) {
  const accent = useModalAccent();
  const { status } = outreach;
  if (!status) {
    return <div style={{ fontSize: 13, color: '#6b7b88', padding: '8px 0' }}>{outreach.error || 'Loading…'}</div>;
  }
  const { need: members, picked } = split(status.members);
  const withPhone = members.filter((m) => m.phone);
  const noNumber = members.length - withPhone.length;
  const texted = withPhone.filter((m) => m.textedAt).length;
  const left = withPhone.length - texted;
  // Some still need to pick, but none of them has a number saved: adding numbers comes first.
  const needNumbers = members.length > 0 && withPhone.length === 0;
  const allPicked = members.length === 0 && picked.length > 0;
  const textDone = allPicked || (withPhone.length > 0 && left === 0);

  return (
    <>
      {/* Text message */}
      <div style={{ border: textDone ? '1.5px solid #cfe9db' : '1px solid #d7e0e8', background: textDone ? '#f4fbf7' : '#fff', borderRadius: 14, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CardIcon done={textDone}><MessageCircle size={15} /></CardIcon>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f1720' }}>Text message</div>
            <div style={{ fontSize: 12.5, color: textDone ? '#14532d' : '#5b6b79' }}>
              {allPicked
                ? 'Everyone has made their picks'
                : needNumbers
                  ? `No numbers saved yet · ${noNumber} ${noNumber === 1 ? 'member needs' : 'members need'} one`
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
        <button type="button" disabled={allPicked} onClick={() => onView(needNumbers ? 'one' : mode)} style={{ ...primaryButton(allPicked, accent), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
          {needNumbers ? <BookUser size={17} /> : <MessageCircle size={17} />}
          {allPicked
            ? 'No one left to text'
            : needNumbers
              ? 'Add phone numbers'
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
        {noNumber > 0 && !needNumbers ? (
          <button type="button" onClick={() => onView('one')} style={{ ...link, fontSize: 12, color: '#8a5a00', marginTop: -4 }}>
            {`${noNumber} ${noNumber === 1 ? 'member has' : 'members have'} no number yet · Add`}
          </button>
        ) : null}
      </div>
    </>
  );
}

// ── Group text screen ────────────────────────────────────────────────────────

export function GroupTextView<S>({ outreach, message, onSession, onOneByOne }: { outreach: Outreach; message: string; onSession: (payload: S) => void; onOneByOne: () => void }) {
  const accent = useModalAccent();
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
            style={{ ...primaryButton(false, accent), padding: '14px 16px', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', boxSizing: 'border-box' }}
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
          {sectionHead(
            `STILL NEED TO PICK · ${need.length}`,
            texted.length ? (
              <span style={{ letterSpacing: 0, display: 'inline-flex', gap: 10 }}>
                <span style={{ fontWeight: 700, color: '#1f7a4a' }}>{`${texted.length} texted`}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Undo all ${texted.length}? Use this if the group text was opened but never sent.`)) outreach.undoText(texted.map((m) => m.id));
                  }}
                  style={{ ...link, fontSize: 12, color: '#6b7b88', fontWeight: 700 }}
                >
                  Undo all
                </button>
              </span>
            ) : null,
          )}
          {need.map((m) =>
            m.phone ? (
              <div key={m.id} style={{ ...row, padding: '9px 12px', background: m.textedAt ? '#f4fbf7' : '#fff' }}>
                {m.textedAt ? <CheckCircle2 size={18} color="#1f7a4a" /> : <Circle size={18} color="#c3cfda" strokeWidth={2.4} />}
                <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                {m.textedAt ? <TextedMark member={m} onUndo={outreach.undoText} /> : <span style={{ fontSize: 12, fontWeight: 700, color: '#6b7b88', flexShrink: 0 }}>In the group text</span>}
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
            href={smsLink([next.phone!], withUserLine(message, next.email))}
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
                <TextedMark member={m} onUndo={outreach.undoText} />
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

