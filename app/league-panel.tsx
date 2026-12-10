'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Copy, KeyRound, Layers, LogOut, Pencil, Plus, RefreshCw, Shuffle, Trash2, Trophy, Users, X } from 'lucide-react';
import { formatPhone, formatPhoneInput, normalizePhone } from './lib/phone';
import { DOWNLOAD_LINK } from './lib/pool-message';
import { tierForLimit, type LeagueTier } from './lib/league-passes';
import type { PaywallMode } from './paywall';
import { VenmoMark } from './venmo-mark';
import { ConfirmPopup } from './confirm-popup';

// The original Golf Majors Pool league can't be deleted.
const ORIGINAL_LEAGUE_ID = 'golf-majors-pool';
// The smallest the Leagues panel is shrunk to fit a short screen (below this it scrolls instead).
const FIT_MIN = 0.74;
// The narrowest the Leagues panel is laid out; a narrower screen shows it shrunk.
const LAYOUT_MIN = 350;

// League screens: the gate shown to a signed-in user who isn't in a league yet, and the
// "Leagues" panel (switch, join, create, invite, delete account). Both talk to the API and hand
// the refreshed session back through onSession.

export type LeagueSummary = { id: string; name: string; role: 'member' | 'commissioner'; adminView?: boolean };

type SessionLike = { error?: string };

const navy = '#173b63';

const inputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  borderRadius: 14,
  border: '1px solid #d7e0e8',
  padding: '12px 14px',
  fontSize: 15,
  background: '#fff',
  color: '#0f1720',
};

const primaryButton = (busy: boolean, disabled = false): CSSProperties => ({
  border: 'none',
  borderRadius: 14,
  padding: '12px 16px',
  background: disabled ? '#c9d3de' : 'linear-gradient(135deg, #173b63 0%, #2f5f96 100%)',
  color: '#fff',
  fontSize: 15,
  fontWeight: 800,
  cursor: busy ? 'wait' : disabled ? 'not-allowed' : 'pointer',
  opacity: busy ? 0.7 : 1,
  boxShadow: disabled ? 'none' : '0 6px 14px rgba(23,59,99,0.22)',
});

// A tappable row that opens a form under it (Join a league, Create a league).
function ActionRow({ icon, title, sub, open, onToggle, children, compact = false }: { icon: ReactNode; title: string; sub: string; open: boolean; onToggle: () => void; children: ReactNode; compact?: boolean }) {
  return (
    <div style={{ border: open ? `1.5px solid ${navy}` : '1px solid #e4ebf2', borderRadius: 16, background: '#fff', overflow: 'hidden' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: compact ? 10 : 12, padding: compact ? '8px 10px' : '11px 12px', background: open ? '#f4f8fc' : '#fff', border: 'none', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
      >
        <span style={{ width: compact ? 30 : 34, height: compact ? 30 : 34, borderRadius: compact ? 9 : 10, background: '#edf3fa', color: navy, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 14.5, fontWeight: 800, color: '#0f1720' }}>{title}</span>
          <span style={{ display: 'block', fontSize: 12, color: '#6b7b88', marginTop: 1 }}>{sub}</span>
        </span>
        <ChevronDown size={17} color="#a3b1bf" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
      </button>
      {open ? <div style={{ padding: '4px 14px 14px', borderTop: '1px solid #e6ecf2', paddingTop: 14 }}>{children}</div> : null}
    </div>
  );
}

const secondaryButton: CSSProperties = {
  border: '1px solid #d7e0e8',
  borderRadius: 14,
  padding: '11px 16px',
  background: '#fff',
  color: '#0f1720',
  fontSize: 14,
  fontWeight: 800,
  cursor: 'pointer',
};

const sectionLabel: CSSProperties = {
  fontSize: 11,
  textTransform: 'uppercase',
  fontWeight: 800,
  color: '#7a8a99',
  letterSpacing: '0.08em',
  margin: '0 0 6px 4px',
};

async function postJson<T extends SessionLike>(url: string, body: unknown, method = 'POST'): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await res.json().catch(() => ({}))) as T;
  if (!res.ok) {
    throw new Error(payload.error ?? 'Something went wrong. Please try again.');
  }
  return payload;
}

// The account's own mobile number (optional): add, change or remove it.
// The account's mobile number: add, change or remove (account menu → Settings → Mobile number).
export function PhoneForm<T extends SessionLike>({ phone, onSession }: { phone: string | null; onSession: (payload: T) => void }) {
  const [value, setValue] = useState(phone ? formatPhone(phone) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const save = async (next: string) => {
    setError('');
    setSaved('');
    if (next.trim()) {
      try {
        normalizePhone(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Check your number.');
        return;
      }
    }
    setBusy(true);
    try {
      onSession(await postJson<T>('/api/account/phone', { phone: next }, 'PATCH'));
      if (!next.trim()) setValue('');
      setSaved(next.trim() ? 'Saved.' : 'Removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your number.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(event) => { event.preventDefault(); void save(value); }} style={{ display: 'grid', gap: 10 }}>
      <div style={{ fontSize: 13, color: '#5b6b79', lineHeight: 1.45 }}>Optional. Your commissioner uses it to text the pool. Only commissioners of your leagues can see it.</div>
      <input value={value} onChange={(event) => setValue(formatPhoneInput(event.target.value))} placeholder="(555) 123-4567" aria-label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" style={inputStyle} />
      {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
      {saved ? <div style={{ fontSize: 13, color: '#15803d' }}>{saved}</div> : null}
      <div style={{ display: 'flex', gap: 8 }}>
        {phone ? (
          <button type="button" disabled={busy} onClick={() => void save('')} style={{ ...secondaryButton, flex: 1 }}>Remove</button>
        ) : null}
        <button type="submit" disabled={busy || !value.trim()} style={{ ...primaryButton(busy, !value.trim()), flex: 1 }}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}

function JoinForm<T extends SessionLike>({
  initialCode,
  onSession,
  submitLabel = 'Join League',
}: {
  initialCode?: string;
  onSession: (payload: T) => void;
  submitLabel?: string;
}) {
  const [code, setCode] = useState(initialCode ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
          onSession(await postJson<T>('/api/pool/join', { joinCode: code }));
          setCode('');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to join.');
        } finally {
          setBusy(false);
        }
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <input
        value={code}
        onChange={(event) => setCode(event.target.value.toUpperCase())}
        placeholder="League code"
        autoCapitalize="characters"
        autoComplete="off"
        style={{ ...inputStyle, letterSpacing: '0.12em', fontWeight: 800 }}
      />
      {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
      <button type="submit" disabled={busy || !code.trim()} style={primaryButton(busy, !code.trim())}>
        {busy ? 'Joining…' : submitLabel}
      </button>
    </form>
  );
}

function CreateForm<T extends SessionLike>({ onSession }: { onSession: (payload: T) => void }) {
  const [name, setName] = useState('');
  const [venmo, setVenmo] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
          onSession(await postJson<T>('/api/leagues', { name, venmoEnabled: venmo !== false }));
          setName('');
          setVenmo(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to create the league.');
        } finally {
          setBusy(false);
        }
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="League name"
        maxLength={60}
        style={inputStyle}
      />
      <div style={{ display: 'grid', gap: 8, textAlign: 'left' }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f1720' }}>How will members pay entry fees?</div>
        {([
          { on: true, title: 'Venmo', sub: 'Members pay in one tap after picks, you pay winners in a few taps, and payments are tracked for you.' },
          { on: false, title: 'Another way', sub: 'Cash, Zelle, whatever you like. You mark who has paid.' },
        ] as const).map((opt) => {
          const picked = venmo === opt.on;
          return (
            <button
              key={opt.title}
              type="button"
              onClick={() => setVenmo(opt.on)}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 10, textAlign: 'left', padding: '10px 12px', borderRadius: 12, cursor: 'pointer', border: picked ? `2px solid ${opt.on ? '#008CFF' : navy}` : '1px solid #d7e0e8', background: picked ? (opt.on ? '#eef7ff' : '#f2f6fb') : '#fff', margin: picked ? 0 : '1px' }}
            >
              <span style={{ width: 18, height: 18, borderRadius: 999, flexShrink: 0, marginTop: 1, border: picked ? `5px solid ${opt.on ? '#008CFF' : navy}` : '1.5px solid #aab7c4', background: '#fff' }} />
              <span>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: '#0f1720' }}>{opt.on ? <>Use <VenmoMark tone="blue" height="0.8em" /></> : opt.title}</span>
                <span style={{ display: 'block', fontSize: 12, color: '#5b6b79', lineHeight: 1.4, marginTop: 2 }}>{opt.sub}</span>
              </span>
            </button>
          );
        })}
        <div style={{ fontSize: 11.5, color: '#7a8896' }}>You can change this any time in Admin → Entry Fees.</div>
      </div>
      {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
      <button type="submit" disabled={busy || name.trim().length < 3 || venmo === null} style={primaryButton(busy, name.trim().length < 3 || venmo === null)}>
        {busy ? 'Creating…' : 'Create League'}
      </button>
    </form>
  );
}

// The text "Copy invite link" copies: everything a friend needs, one item per line.
export function inviteTextFor(joinCode: string, leagueName: string) {
  return ['Golf Majors Pool', DOWNLOAD_LINK, `League Code: ${joinCode}`, `League Name: ${leagueName}`].join('\n');
}

// A random league code: 6 characters, leaving out ones that are easy to misread (0/O, 1/I/L).
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

function InviteBox<T extends SessionLike>({ joinCode, leagueName, onSession }: { joinCode: string; leagueName: string; onSession: (payload: T) => void }) {
  const [copied, setCopied] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newDone, setNewDone] = useState(false);
  // The "New code is live" note goes away after 5 seconds.
  useEffect(() => {
    if (!newDone) return;
    const timer = window.setTimeout(() => setNewDone(false), 5000);
    return () => window.clearTimeout(timer);
  }, [newDone]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteTextFor(joinCode, leagueName));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the code stays visible to copy by hand.
    }
  };

  return (
    <div style={{ border: '1px solid #e4ebf2', borderRadius: 16, padding: 12, background: '#f7f9fc', display: 'grid', gap: 9 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ fontSize: 11, textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.04em', color: '#5b6b79' }}>League code</div>
        <div style={{ fontSize: 18, fontWeight: 900, letterSpacing: '0.14em', color: '#0f1720' }}>{joinCode}</div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => void copy()} style={{ ...primaryButton(false), flex: 1.4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '9px 12px', whiteSpace: 'nowrap' }}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Invite copied' : 'Copy invite link'}
        </button>
        <button
          type="button"
          onClick={() => { setNewOpen((v) => !v); setNewDone(false); }}
          style={{ ...secondaryButton, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '9px 12px', whiteSpace: 'nowrap', ...(newOpen ? { borderColor: navy, color: navy, background: '#eef4fb' } : {}) }}
        >
          <RefreshCw size={15} /> New code
        </button>
      </div>
      {newDone ? (
        <div style={{ fontSize: 12, fontWeight: 700, color: '#1f8d4e', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>New code is live. Old link no longer works.</div>
      ) : null}
      {newOpen ? (
        <NewCodeCard<T>
          currentCode={joinCode}
          onSession={onSession}
          onCancel={() => setNewOpen(false)}
          onSaved={() => { setNewOpen(false); setNewDone(true); }}
        />
      ) : null}
    </div>
  );
}

// "New code": a random one or one the commissioner types. Nothing changes until "Save code": the
// Random tab starts on the current code, and only "Shuffle" puts a new one up. The old code keeps
// working until it's saved. The server checks that no other league has it.
function NewCodeCard<T extends SessionLike>({ currentCode, onSession, onCancel, onSaved }: {
  currentCode: string;
  onSession: (payload: T) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState<'random' | 'custom'>('random');
  const [random, setRandom] = useState(currentCode);
  // "Save code" on the code they already have: nothing to change, so say how.
  const [sameOpen, setSameOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const customOk = /^[A-Z0-9]{4,12}$/.test(custom);
  const code = mode === 'random' ? random : custom;
  const canSave = !busy && (mode === 'random' || customOk);

  const save = async () => {
    if (code === currentCode.toUpperCase()) {
      setSameOpen(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSession(await postJson<T>('/api/commissioner/join-code', { code }));
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to change the code.';
      // A random code someone else already has: just offer another.
      if (mode === 'random' && /taken/i.test(message)) {
        setRandom(randomCode());
        setError('That one was taken, so here’s another. Tap Save code again.');
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const tab = (value: 'random' | 'custom', label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => { setMode(value); setError(''); }}
      style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px 10px', borderRadius: 10, border: 'none', cursor: 'pointer',
        fontSize: 13.5, fontWeight: 800,
        background: mode === value ? '#fff' : 'transparent',
        color: mode === value ? navy : '#6b7b88',
        boxShadow: mode === value ? '0 1px 4px rgba(15,23,32,0.12)' : 'none',
      }}
    >
      {icon}{label}
    </button>
  );

  return (
    <div style={{ display: 'grid', gap: 12, background: '#fff', border: '1px solid #dbe5ef', borderRadius: 14, padding: 12, boxShadow: '0 6px 18px rgba(23,59,99,0.08)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: '#eef4fb', color: navy }}>
          <KeyRound size={16} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 900, color: '#0f1720' }}>Change league code</div>
          <div style={{ fontSize: 11.5, color: '#7a8a99', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Random, or pick your own</div>
        </div>
        <button type="button" aria-label="Close" onClick={onCancel} style={{ width: 28, height: 28, flexShrink: 0, borderRadius: '50%', border: '1px solid #e4ebf2', background: '#f7f9fc', color: '#5b6b79', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
          <X size={14} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 13, background: '#eef2f6' }}>
        {tab('random', 'Random', <Shuffle size={14} />)}
        {tab('custom', 'Custom', <Pencil size={14} />)}
      </div>

      {mode === 'random' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1.5px dashed #c9d6e3', borderRadius: 12, padding: '10px 10px 10px 14px', background: '#f7f9fc' }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 22, fontWeight: 900, letterSpacing: '0.18em', color: '#0f1720', fontVariantNumeric: 'tabular-nums' }}>{random}</div>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setRandom(randomCode()); setError(''); }}
            style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #d7e0e8', background: '#fff', borderRadius: 999, padding: '7px 12px', fontSize: 13, fontWeight: 800, color: navy, cursor: 'pointer' }}
          >
            <Shuffle size={14} /> Shuffle
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ position: 'relative' }}>
            <input
              value={custom}
              onChange={(event) => { setCustom(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)); setError(''); }}
              placeholder="e.g. BIRDIES"
              aria-label="Your league code"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              style={{ ...inputStyle, fontSize: custom ? 20 : 16, fontWeight: custom ? 900 : 500, letterSpacing: custom ? '0.16em' : 'normal', paddingRight: 56 }}
            />
            <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 12, fontWeight: 700, color: customOk ? '#1f8d4e' : '#9aa9b6' }}>{custom.length}/12</span>
          </div>
          <div style={{ fontSize: 12, color: custom && !customOk ? '#a06000' : '#7a8a99' }}>
            {custom && custom.length < 4 ? 'At least 4 characters' : '4 to 12 letters or numbers'}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: '#8a5300', background: '#fff6e8', borderRadius: 10, padding: '8px 10px', lineHeight: 1.4 }}>
        <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>Once you save, <b>{currentCode}</b> and invites already sent stop working. Current members aren&apos;t affected.</span>
      </div>

      {error ? <div style={{ fontSize: 13, color: '#a61b1b', lineHeight: 1.4 }}>{error}</div> : null}

      {sameOpen ? (
        <ConfirmPopup
          title="That's your current code"
          icon={<KeyRound size={18} />}
          message={
            mode === 'random'
              ? <><b>{currentCode}</b> is already your league code, so there&apos;s nothing to save. To change it, tap <b>Shuffle</b> for a new code, then <b>Save code</b>.</>
              : <><b>{currentCode}</b> is already your league code, so there&apos;s nothing to save. Type a different code, or tap <b>Random</b> and then <b>Shuffle</b>.</>
          }
          confirmLabel="OK"
          hideCancel
          onCancel={() => setSameOpen(false)}
          onConfirm={() => setSameOpen(false)}
        />
      ) : null}

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onCancel} style={{ ...secondaryButton, flex: 1, padding: '10px 12px' }}>
          Cancel
        </button>
        <button type="button" disabled={!canSave} onClick={() => void save()} style={{ ...primaryButton(busy, !canSave), flex: 1, padding: '10px 12px' }}>
          {busy ? 'Saving…' : 'Save code'}
        </button>
      </div>
    </div>
  );
}

// The current league's plan (commissioners of paid leagues): size, members used, season paid.
function PlanBox({
  plan,
  onOpenPaywall,
}: {
  plan: { id: string; name: string; memberLimit: number | null; memberCount: number; paidSeason: number | null; seasonExpired: boolean };
  onOpenPaywall: (mode: PaywallMode) => void;
}) {
  const tier = tierForLimit(plan.memberLimit);
  const full = plan.memberLimit !== null && plan.memberCount >= plan.memberLimit;
  return (
    <div>
      <div style={sectionLabel}>This league&apos;s plan</div>
      <div style={{ border: `1px solid ${plan.seasonExpired ? '#e7a3a3' : '#e4ebf2'}`, borderRadius: 16, padding: '10px 12px', background: plan.seasonExpired ? '#fbf1f1' : '#f7f9fc', display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f1720' }}>
              {plan.memberLimit ? `Up to ${plan.memberLimit} members` : 'No member limit'} · {plan.memberCount} joined
            </div>
            <div style={{ marginTop: 1, fontSize: 12.5, color: plan.seasonExpired ? '#a61b1b' : '#5b6b79' }}>
              {plan.seasonExpired
                ? `Season pass expired${plan.paidSeason ? ` (was ${plan.paidSeason})` : ''}. Members can't join or make picks until it's renewed.`
                : `Paid for the ${plan.paidSeason} season.${full ? ' The league is full.' : ''}`}
            </div>
          </div>
          {!plan.seasonExpired && tier && tier < 100 ? (
            <button type="button" onClick={() => onOpenPaywall({ kind: 'upgrade', leagueId: plan.id, leagueName: plan.name, currentTier: tier as LeagueTier, memberCount: plan.memberCount })} style={{ ...(full ? primaryButton(false) : secondaryButton), flexShrink: 0, padding: '8px 12px', fontSize: 13 }}>
              Upgrade
            </button>
          ) : null}
        </div>
        {plan.seasonExpired ? (
          <button type="button" onClick={() => onOpenPaywall({ kind: 'renew', leagueId: plan.id, leagueName: plan.name, memberCount: plan.memberCount })} style={primaryButton(false)}>
            Renew for this season
          </button>
        ) : null}
      </div>
    </div>
  );
}

// Signed in, but not in any league yet.
export function LeagueGate<T extends SessionLike>({
  displayName,
  canCreateLeague,
  initialJoinCode,
  onSession,
  onSignOut,
  onOpenPaywall,
}: {
  displayName: string;
  canCreateLeague: boolean;
  initialJoinCode?: string;
  onSession: (payload: T) => void;
  onSignOut: () => void;
  onOpenPaywall: (mode: PaywallMode) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  return (
    <section style={{ marginTop: 24, display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: 'min(480px, calc(100vw - 48px))', background: '#fff', borderRadius: 24, padding: 22, boxShadow: '0 18px 40px rgba(9, 34, 51, 0.08)', display: 'grid', gap: 18 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={18} color="#2f5f96" />
            <div style={{ fontSize: 20, fontWeight: 900 }}>Join a league</div>
          </div>
          <div style={{ marginTop: 8, fontSize: 14, color: '#5b6b79', lineHeight: 1.5 }}>
            Welcome, {displayName}. Enter the league code your commissioner sent you, or open their invite link.
          </div>
        </div>

        <JoinForm<T> initialCode={initialJoinCode} onSession={onSession} />

        <div style={{ borderTop: '1px solid #eef2f6', paddingTop: 14 }}>
          <div style={sectionLabel}>Or start your own</div>
          {canCreateLeague ? (
            <ActionRow icon={<Plus size={18} />} title="Create a league" sub="Start your own pool and invite friends" open={createOpen} onToggle={() => setCreateOpen((v) => !v)}>
              <CreateForm<T> onSession={onSession} />
            </ActionRow>
          ) : (
            <button type="button" onClick={() => onOpenPaywall({ kind: 'create' })} style={{ ...secondaryButton, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Plus size={16} /> Create a league
            </button>
          )}
        </div>

        <button type="button" onClick={onSignOut} style={{ ...secondaryButton, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </section>
  );
}

// The "Leagues" panel, shown in a modal from the account menu or the Commissioner Hub.
export function LeagueModal<T extends SessionLike>({
  open,
  onClose,
  leagues,
  activeLeagueId,
  activeJoinCode,
  isCommissioner,
  canCreateLeague,
  initialJoinCode,
  onSession,
  activePlan,
  onOpenPaywall,
  onSignedOut,
}: {
  open: boolean;
  onClose: () => void;
  leagues: LeagueSummary[];
  activeLeagueId: string | null;
  activeJoinCode: string | null;
  isCommissioner: boolean;
  canCreateLeague: boolean;
  initialJoinCode?: string;
  onSession: (payload: T) => void;
  // The league being viewed: its plan, for the commissioner's upgrade / renew options.
  activePlan: {
    id: string;
    name: string;
    plan: string;
    memberLimit: number | null;
    memberCount: number;
    paidSeason: number | null;
    seasonExpired: boolean;
  } | null;
  onOpenPaywall: (mode: PaywallMode) => void;
  // Deleting the league together with your own account signed you out.
  onSignedOut?: () => void;
}) {
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveError, setLeaveError] = useState('');
  // The commissioner's "Delete league" (asks in a pop-up first).
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // Asked in the Delete League pop-up: delete your own account with it (not in the admin's view).
  const [deleteAccountToo, setDeleteAccountToo] = useState(false);
  // Join / Create open only when tapped (an invite link opens Join).
  const [openRow, setOpenRow] = useState<'join' | 'create' | null>(initialJoinCode ? 'join' : null);

  // With nothing opened, the whole panel fits on one screen: it's laid out compactly, and on a
  // short screen it's shrunk to fit (down to FIT_MIN; below that it scrolls). An opened form
  // (Join, Create, Mobile number) shows full size and scrolls.
  const panelRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, width: 440, room: 0, natural: 0 });
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const panel = panelRef.current;
      const roomEl = roomRef.current;
      if (!panel || !roomEl) return;
      const room = roomEl.offsetHeight;
      // Laid out at least LAYOUT_MIN wide (narrower squeezes the buttons), then shrunk to the screen.
      const space = window.innerWidth - 32;
      const width = Math.max(LAYOUT_MIN, Math.min(440, space));
      const widthScale = Math.min(1, space / width);
      const natural = panel.scrollHeight;
      const heightScale = openRow === null && natural * widthScale > room ? Math.max(FIT_MIN, room / natural) : 1;
      const scale = Math.min(widthScale, heightScale);
      setFit((f) => (f.scale === scale && f.width === width && f.room === room && f.natural === natural ? f : { scale, width, room, natural }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (panelRef.current?.firstElementChild) observer.observe(panelRef.current.firstElementChild);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [open, openRow, leagues.length]);

  if (!open) return null;

  const activeLeague = leagues.find((league) => league.id === activeLeagueId) ?? null;

  const handleSession = (payload: T) => {
    onSession(payload);
    onClose();
  };

  const { scale } = fit;
  // The panel is laid out at full size and drawn scaled; the box around it takes the scaled size.
  const panelMax = fit.room ? fit.room / scale : undefined;
  const shownHeight = fit.room ? Math.min(fit.natural || fit.room, fit.room / scale) * scale : undefined;
  const canDelete = !!activeLeague && isCommissioner && activePlan?.id === activeLeague.id && activeLeague.id !== ORIGINAL_LEAGUE_ID;
  const canLeave = !!activeLeague && !isCommissioner;

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(9,20,34,0.62)', backdropFilter: 'blur(7px)', WebkitBackdropFilter: 'blur(7px)', zIndex: 950, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      {/* The room the panel has (the screen less margins and the phone's safe areas). */}
      <div ref={roomRef} aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 'calc(100svh - 32px - var(--safe-y))', visibility: 'hidden', pointerEvents: 'none' }} />
      <div style={{ width: fit.width * scale, height: shownHeight, flexShrink: 0, position: 'relative' }}>
      <div
        ref={panelRef}
        onClick={(event) => event.stopPropagation()}
        style={{ width: fit.width, maxHeight: panelMax ?? 'calc(100svh - 32px - var(--safe-y))', overflowY: 'auto', background: '#fff', borderRadius: 22, border: '1px solid rgba(23, 59, 99, 0.10)', boxShadow: '0 24px 60px rgba(9,34,51,0.32), 0 4px 14px rgba(9,34,51,0.10)', transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: 'top left', boxSizing: 'border-box' }}
      >
       <div>
        <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #10294a 0%, #173b63 45%, #2f5f96 100%)', color: '#fff', padding: '12px 14px 12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ position: 'absolute', right: -40, top: -50, width: 150, height: 150, borderRadius: '50%', background: 'radial-gradient(circle, rgba(90,190,255,0.28) 0%, rgba(90,190,255,0) 70%)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', width: 38, height: 38, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #5abeff 0%, #2f7fd0 100%)', border: '2px solid rgba(255,255,255,0.55)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }}>
            <Layers size={18} />
          </div>
          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 900, lineHeight: 1.15 }}>Leagues</div>
            <div style={{ marginTop: 2, fontSize: 12, color: 'rgba(255,255,255,0.72)' }}>Switch, join or invite</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ position: 'relative', background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: 999, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 12, display: 'grid', gap: 12 }}>
          {leagues.length > 0 ? (
            <div>
              <div style={sectionLabel}>Your leagues</div>
              <div style={{ border: '1px solid #e4ebf2', borderRadius: 16, overflow: 'hidden' }}>
                {leagues.map((league, i) => {
                  const active = league.id === activeLeagueId;
                  return (
                    <button
                      key={league.id}
                      type="button"
                      disabled={active || switching !== null}
                      onClick={async () => {
                        setSwitching(league.id);
                        setError('');
                        try {
                          handleSession(await postJson<T>('/api/leagues/switch', { leagueId: league.id }));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to switch leagues.');
                        } finally {
                          setSwitching(null);
                        }
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 10px',
                        border: 'none',
                        borderTop: i ? '1px solid #eef2f6' : 'none',
                        background: active ? '#f4f8fc' : '#fff',
                        cursor: active ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        font: 'inherit',
                      }}
                    >
                      <span style={{ width: 30, height: 30, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: active ? navy : '#edf3fa', color: active ? '#fff' : navy }}>
                        <Trophy size={16} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 14.5, fontWeight: 800, color: '#0f1720', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{league.name}</span>
                        <span style={{ display: 'block', fontSize: 12, color: '#6b7b88', marginTop: 1 }}>
                          {league.adminView ? 'Admin view (not a member)' : league.role === 'commissioner' ? 'Commissioner' : 'Member'}
                        </span>
                      </span>
                      {active ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 800, color: '#1f6b40', background: '#e3f1e8', borderRadius: 999, padding: '3px 9px', flexShrink: 0 }}>
                          <Check size={13} /> Viewing
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12.5, fontWeight: 800, color: '#2f5f96', flexShrink: 0 }}>
                          {switching === league.id ? 'Switching…' : <>Switch <ChevronRight size={15} color="#a3b1bf" /></>}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {error ? <div style={{ marginTop: 8, fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
            </div>
          ) : null}

          {isCommissioner && activePlan && activePlan.plan !== 'founder' ? (
            <PlanBox plan={activePlan} onOpenPaywall={(mode) => { onClose(); onOpenPaywall(mode); }} />
          ) : null}

          {isCommissioner && activeJoinCode ? (
            <div>
              <div style={sectionLabel}>Invite people to this league</div>
              <InviteBox<T> joinCode={activeJoinCode} leagueName={activePlan?.name ?? activeLeague?.name ?? ''} onSession={onSession} />
            </div>
          ) : null}

          {/* Join, Create and Mobile number sit side by side; the one tapped opens its form below. */}
          <div>
            <div style={sectionLabel}>More leagues</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {([
                { key: 'join', icon: <KeyRound size={17} />, title: 'Join a league', sub: 'Have a code?' },
                { key: 'create', icon: <Plus size={17} />, title: 'Create a league', sub: 'Start your own' },
              ] as const).map((tile) => {
                const on = openRow === tile.key;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    aria-expanded={on}
                    onClick={() => {
                      if (tile.key === 'create' && !canCreateLeague) { onClose(); onOpenPaywall({ kind: 'create' }); return; }
                      setOpenRow((r) => (r === tile.key ? null : tile.key));
                    }}
                    style={{ border: on ? `1.5px solid ${navy}` : '1px solid #e4ebf2', borderRadius: 14, background: on ? '#f4f8fc' : '#fff', padding: '9px 6px 8px', cursor: 'pointer', display: 'grid', justifyItems: 'center', gap: 4, textAlign: 'center', font: 'inherit', minWidth: 0 }}
                  >
                    <span style={{ width: 30, height: 30, borderRadius: 9, background: '#edf3fa', color: navy, display: 'grid', placeItems: 'center' }}>{tile.icon}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0f1720', lineHeight: 1.2 }}>{tile.title}</span>
                    <span style={{ fontSize: 11, color: '#6b7b88', lineHeight: 1.2, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tile.sub}</span>
                  </button>
                );
              })}
            </div>
            {openRow ? (
              <div style={{ marginTop: 8, border: `1.5px solid ${navy}`, borderRadius: 14, padding: 14, background: '#fff' }}>
                {openRow === 'join' ? <JoinForm<T> initialCode={initialJoinCode} onSession={handleSession} /> : null}
                {openRow === 'create' ? <CreateForm<T> onSession={handleSession} /> : null}
              </div>
            ) : null}
          </div>

          {/* Members can leave the league they're viewing (the commissioner hands the role over
              first); the commissioner, or the app admin, can delete it. Both ask in a pop-up. */}
          {canLeave || canDelete ? (
            <div style={{ borderTop: '1px solid #e2e8ef', paddingTop: 12 }}>
              <button
                type="button"
                onClick={() => {
                  if (canDelete) { setDeleteError(''); setDeleteAccountToo(false); setDeleteOpen(true); }
                  else { setLeaveError(''); setLeaveOpen(true); }
                }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: '1px solid #f1d0cc', borderRadius: 14, padding: '10px 14px', background: '#fef6f5', color: '#b42318', fontSize: 14.5, fontWeight: 800, cursor: 'pointer' }}
              >
                {canDelete ? <><Trash2 size={16} /> Delete League</> : <><LogOut size={16} /> Leave League</>}
              </button>
            </div>
          ) : null}
        </div>
       </div>
      </div>
      </div>

      {leaveOpen && activeLeague ? (
        <ConfirmPopup
          title={`Leave ${activeLeague.name}?`}
          icon={<LogOut size={18} />}
          message="Your picks in this league are removed. You can rejoin later with its code."
          confirmLabel="Leave League"
          busyLabel="Leaving…"
          busy={leaveBusy}
          danger
          error={leaveError}
          onCancel={() => setLeaveOpen(false)}
          onConfirm={async () => {
            setLeaveBusy(true);
            setLeaveError('');
            try {
              const payload = await postJson<T>('/api/leagues/leave', { leagueId: activeLeague.id });
              setLeaveOpen(false);
              handleSession(payload);
            } catch (err) {
              setLeaveError(err instanceof Error ? err.message : 'Unable to leave the league.');
            } finally {
              setLeaveBusy(false);
            }
          }}
        />
      ) : null}

      {deleteOpen && activeLeague && activePlan ? (
        <ConfirmPopup
          title="Delete this league?"
          icon={<Trash2 size={18} />}
          message={
            <div style={{ display: 'grid', gap: 12 }}>
              {/* The league you're viewing: the one that will be deleted. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid #e4ebf2', borderRadius: 14, background: '#f7f9fc', padding: '10px 12px' }}>
                <span style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: navy, color: '#fff' }}>
                  <Trophy size={17} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#7a8a99' }}>You&apos;re viewing</span>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 900, color: '#0f1720', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeLeague.name}</span>
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#5b6b79', flexShrink: 0 }}>
                  {activePlan.memberCount} member{activePlan.memberCount === 1 ? '' : 's'}
                </span>
              </div>
              <div>
                Are you sure you want to delete this league?{' '}
                {activePlan.memberCount > 1
                  ? <>It&apos;s deleted for all {activePlan.memberCount} members, with every pick, standing, payout and message in it. Members keep their accounts; they&apos;re signed out and told it was deleted the next time they sign in.</>
                  : <>Every pick, standing and payout in it is deleted.</>}
                {activePlan.paidSeason ? ' The season pass is not refunded.' : ''} <b style={{ color: '#0f1720' }}>This can&apos;t be undone.</b>
              </div>
            </div>
          }
          confirmLabel="Delete League"
          busyLabel="Deleting…"
          busy={deleteBusy}
          danger
          error={deleteError}
          // You can delete your own account in the same step (the admin's view of someone else's league can't).
          extra={activeLeague.adminView ? null : (
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, fontWeight: 700, color: '#b42318', cursor: 'pointer', lineHeight: 1.4 }}>
              <input type="checkbox" checked={deleteAccountToo} disabled={deleteBusy} onChange={(event) => setDeleteAccountToo(event.target.checked)} style={{ marginTop: 2, width: 16, height: 16, flexShrink: 0 }} />
              <span>Also delete my account (you&apos;re signed out, and your email can be used for a new account)</span>
            </label>
          )}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={async () => {
            setDeleteBusy(true);
            setDeleteError('');
            try {
              const payload = await postJson<T & { signedOut?: boolean }>('/api/leagues/delete', {
                leagueId: activeLeague.id,
                confirm: 'DELETE',
                deleteAccount: deleteAccountToo && !activeLeague.adminView,
              });
              setDeleteOpen(false);
              if (payload.signedOut) {
                onSignedOut?.();
                return;
              }
              handleSession(payload);
            } catch (err) {
              setDeleteError(err instanceof Error ? err.message : 'Unable to delete the league.');
            } finally {
              setDeleteBusy(false);
            }
          }}
        />
      ) : null}
    </div>
  );
}

// Permanently deletes the signed-in account (from the account menu's Settings). Asks for DELETE first.
type DeletionPreview = { soloLeagues: string[]; sharedLeagues: { name: string; members: number; canDelete: boolean }[] };

export function DeleteAccountForm({ onCancel, onDeleted }: { onCancel: () => void; onDeleted: () => void }) {
  const [deleteText, setDeleteText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // Leagues this account runs: ones it runs alone go with it; ones with other members only if chosen.
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [deleteLeagues, setDeleteLeagues] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  useEffect(() => {
    let live = true;
    fetch('/api/account')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DeletionPreview | null) => {
        if (live && data && Array.isArray(data.soloLeagues)) setPreview(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const shared = preview?.sharedLeagues ?? [];
  const deletable = shared.filter((league) => league.canDelete);
  const stuck = shared.filter((league) => !league.canDelete);
  const blocked = stuck.length > 0 || (deletable.length > 0 && !deleteLeagues);
  const names = (list: string[]) => (list.length <= 1 ? list[0] ?? '' : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  const memberCount = deletable.reduce((sum, league) => sum + league.members, 0);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ fontSize: 15, fontWeight: 900, color: '#0f1720' }}>Delete account</div>
      <div style={{ fontSize: 14, color: '#0f1720', lineHeight: 1.5 }}>
        This permanently deletes your account and your picks in every league.
        {preview && preview.soloLeagues.length > 0 ? (
          <> Your league{preview.soloLeagues.length > 1 ? 's' : ''} <b>{names(preview.soloLeagues)}</b> (just you) {preview.soloLeagues.length > 1 ? 'are' : 'is'} deleted too.</>
        ) : null}
      </div>
      {deletable.length > 0 ? (
        <div style={{ border: '1px solid #f1b9b3', background: '#fef3f2', borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 13.5, color: '#0f1720', lineHeight: 1.45 }}>
            You&apos;re the commissioner of <b>{names(deletable.map((league) => league.name))}</b>. Delete {deletable.length > 1 ? 'those leagues' : 'the league'} too, or
            make another member commissioner first (Commish → Member Management).
          </div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, fontWeight: 700, color: '#b42318', cursor: 'pointer', lineHeight: 1.4 }}>
            <input type="checkbox" checked={deleteLeagues} onChange={(event) => setDeleteLeagues(event.target.checked)} style={{ marginTop: 2, width: 16, height: 16, flexShrink: 0 }} />
            <span>
              Also delete {names(deletable.map((league) => league.name))} for all {memberCount} member{memberCount === 1 ? '' : 's'} (their picks, standings and payouts; they keep their accounts)
            </span>
          </label>
        </div>
      ) : null}
      {stuck.length > 0 ? (
        <div style={{ fontSize: 13, color: '#a61b1b', lineHeight: 1.45 }}>
          You&apos;re the commissioner of {names(stuck.map((league) => league.name))}, which can&apos;t be deleted. Make another member commissioner first.
        </div>
      ) : null}
      <div style={{ fontSize: 14, color: '#0f1720' }}>Type <b>DELETE</b> to confirm.</div>
      <input value={deleteText} onChange={(event) => setDeleteText(event.target.value)} placeholder="DELETE" autoCapitalize="characters" style={inputStyle} />
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onCancel} style={{ ...secondaryButton, flex: 1 }}>
          Cancel
        </button>
        <button
          type="button"
          disabled={deleteText !== 'DELETE' || deleteBusy || blocked}
          onClick={() => { setDeleteError(''); setConfirmOpen(true); }}
          style={{ ...primaryButton(deleteBusy), flex: 1, background: '#b42318', opacity: deleteText === 'DELETE' && !blocked ? 1 : 0.5 }}
        >
          Delete forever
        </button>
      </div>
      {confirmOpen ? (
        <ConfirmPopup
          title="Delete your account?"
          icon={<Trash2 size={18} />}
          message={
            <>
              Your account and your picks in every league are deleted
              {preview && preview.soloLeagues.length > 0 ? <>, along with <b>{names(preview.soloLeagues)}</b></> : null}
              {deleteLeagues && deletable.length > 0 ? <>, and <b>{names(deletable.map((league) => league.name))}</b> is deleted for all {memberCount} members</> : null}. This can&apos;t be undone.
            </>
          }
          confirmLabel="Delete forever"
          busyLabel="Deleting…"
          busy={deleteBusy}
          danger
          error={deleteError}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            setDeleteBusy(true);
            setDeleteError('');
            try {
              await postJson<SessionLike>('/api/account', { confirm: 'DELETE', deleteLeagues }, 'DELETE');
              setConfirmOpen(false);
              onDeleted();
            } catch (err) {
              setDeleteError(err instanceof Error ? err.message : 'Unable to delete your account.');
            } finally {
              setDeleteBusy(false);
            }
          }}
        />
      ) : null}
    </div>
  );
}
