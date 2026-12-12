'use client';

import { useContext, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { buildLastCallMessage, buildPoolMessage } from './lib/pool-message';
import type { PayoutPlan } from './lib/payout-plan';
import { Modal } from './venmo-ui';
import type { TournamentId } from './lib/pool-store-shared';
import { FounderLeagueContext, TournamentNameInline } from './tournament-wordmark';
import { GroupTextView, OneByOneView, OutreachCards, useOutreach, type OutreachKind, type OutreachView, type TextMode } from './pool-outreach';

// Commissioner tool: a ready-to-send message for tournament week (lock time, entry fee, Venmo,
// payouts, the link and the league code), filled in from the league's settings. The commissioner
// can tweak it, then text it (group or one by one) and see who has it. See pool-outreach.tsx.

export type PoolMessageTournament = {
  id: TournamentId;
  label: string; // short, for the picker
  fullName: string; // in the message
  lockAtIso?: string;
  picksOpen: boolean;
};

export function PoolMessageModal<S = unknown>({
  tournament,
  leagueName,
  joinCode,
  entryFees,
  venmoHandle,
  payoutPlan,
  payouts,
  passShares = {},
  paymentNote,
  commissionerName,
  rosterSize,
  salaryCap,
  onSession,
  showLogo = true,
  headerBg,
  logo,
  startOnLastCall = false,
  onClose,
}: {
  // The current or upcoming tournament.
  tournament: PoolMessageTournament;
  leagueName: string;
  joinCode: string | null;
  entryFees: Partial<Record<TournamentId, number>>;
  venmoHandle: string | null;
  payoutPlan: PayoutPlan | null;
  payouts: Partial<Record<TournamentId, { first: number; second: number; third: number }>>;
  passShares?: Partial<Record<TournamentId, number>>;
  paymentNote: string | null;
  commissionerName: string | null;
  rosterSize: number;
  salaryCap: number;
  onSession: (payload: S) => void;
  // The GMP badge in the header (every league but Founders).
  showLogo?: boolean;
  // The header color (the tournament's) and what shows left of the X in place of the GMP badge
  // (the founder league's white tournament logo).
  headerBg?: string;
  logo?: ReactNode;
  // Opened from the commissioner's evening reminder: show the Last call text first.
  startOnLastCall?: boolean;
  onClose: () => void;
}) {
  const founderLeague = useContext(FounderLeagueContext);
  const timeZone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
  // Which message: "Picks are open" or, as the lock gets close (it starts there in the last 2 days),
  // "Last call" for members who still haven't picked. Each one's texts are tracked on their own.
  const [kind, setKind] = useState<OutreachKind>(() => {
    if (startOnLastCall) return 'last-call';
    const until = tournament.lockAtIso ? Date.parse(tournament.lockAtIso) - Date.now() : NaN;
    return tournament.picksOpen && until > 0 && until <= 2 * 24 * 60 * 60 * 1000 ? 'last-call' : 'open';
  });
  const opening = buildPoolMessage({
    tournamentName: tournament.fullName,
    leagueName,
    lockAtIso: tournament.lockAtIso,
    timeZone,
    entryFee: entryFees[tournament.id] ?? null,
    venmoHandle,
    payoutPlan,
    payouts: payouts[tournament.id] ?? null,
    passShare: passShares[tournament.id] ?? null,
    paymentNote,
    commissionerName,
    joinCode,
    rosterSize,
    salaryCap,
  });
  const lastCall = buildLastCallMessage({ tournamentName: tournament.fullName, leagueName, lockAtIso: tournament.lockAtIso, timeZone, joinCode });
  const standard = kind === 'last-call' ? lastCall : opening;
  // An edit (to each message) is kept until the pop-up closes; otherwise the message follows the league's settings.
  const [edits, setEdits] = useState<Partial<Record<OutreachKind, string>>>({});
  const edited = edits[kind] ?? null;
  const setEdited = (value: string | null) => setEdits((current) => ({ ...current, [kind]: value ?? undefined }));
  const text = edited ?? standard;
  const [editing, setEditing] = useState(false);
  // The whole message in its own pop-up (tap the box), where it can be edited.
  const [fullOpen, setFullOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<OutreachView>('main');
  const [mode, setModeState] = useState<TextMode>(() => {
    try {
      return window.localStorage.getItem('gmp-text-mode') === 'one' ? 'one' : 'group';
    } catch {
      return 'group';
    }
  });
  const setMode = (next: TextMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem('gmp-text-mode', next);
    } catch {
      // Private mode: just this time.
    }
  };
  const outreach = useOutreach(tournament.id, kind);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Before picks open, sending asks first (once per pop-up).
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const guard = (action: () => void) => {
    if (tournament.picksOpen || confirmed) action();
    else setPending(() => action);
  };
  const openView = (next: OutreachView) => guard(() => setView(next));
  const confirmDialog = pending ? (
    <div
      onClick={(event) => { event.stopPropagation(); setPending(null); }}
      style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(9,20,34,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
    >
      <div role="alertdialog" aria-label="Picks aren't open yet" onClick={(event) => event.stopPropagation()} style={{ width: 'min(340px, 100%)', background: '#fff', borderRadius: 18, padding: '20px 18px 14px', boxShadow: '0 20px 50px rgba(9,34,51,0.35)', display: 'grid', gap: 10, textAlign: 'center' }}>
        <div style={{ fontSize: 17, fontWeight: 900, color: '#0f1720' }}>Picks aren&apos;t open yet</div>
        <div style={{ fontSize: 14, color: '#3d4b58', lineHeight: 1.45 }}>
          {`Picks for ${tournament.label} usually open the Monday of tournament week. If you send this now, members can't make picks yet.`}
        </div>
        <button
          type="button"
          onClick={() => { const action = pending; setPending(null); setConfirmed(true); action(); }}
          style={{ marginTop: 4, border: 'none', borderRadius: 12, padding: '12px 14px', background: '#173b63', color: '#fff', fontSize: 15, fontWeight: 900, cursor: 'pointer' }}
        >
          Send anyway
        </button>
        <button type="button" onClick={() => setPending(null)} style={{ border: 'none', background: 'none', color: '#4b5d70', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: 6 }}>
          Wait
        </button>
      </div>
    </div>
  ) : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers: select the text so a long-press copy works.
      setEditing(true);
      setFullOpen(true);
      window.setTimeout(() => {
        textRef.current?.select();
        document.execCommand?.('copy');
      }, 0);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const linkButton = { background: 'none', border: 'none', padding: 0, color: '#2f5f96', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 } as const;
  const fullMessage = fullOpen ? (
    <div
      onClick={(event) => { event.stopPropagation(); setFullOpen(false); setEditing(false); }}
      style={{ position: 'fixed', inset: 0, zIndex: 1090, background: 'rgba(9,20,34,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div role="dialog" aria-label="Full message" onClick={(event) => event.stopPropagation()} style={{ width: 'min(440px, 100%)', maxHeight: 'calc(100svh - 32px - var(--safe-y, 0px))', background: '#fff', borderRadius: 18, boxShadow: '0 20px 50px rgba(9,34,51,0.35)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 14px 10px 18px', borderBottom: '1px solid #e8eef3' }}>
          <div style={{ flex: 1, fontSize: 16, fontWeight: 900, color: '#0f1720' }}>{editing ? 'Edit message' : 'Your message'}</div>
          <button type="button" aria-label="Close" onClick={() => { setFullOpen(false); setEditing(false); }} style={{ background: '#eef2f6', border: 'none', color: '#3d4b58', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
            <X size={16} />
          </button>
        </div>
        {editing ? (
          <textarea
            ref={textRef}
            aria-label="Message"
            value={text}
            onChange={(event) => setEdited(event.target.value)}
            style={{ margin: 14, height: 300, maxHeight: '50svh', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #d7e0e8', padding: '10px 12px', fontSize: 16, lineHeight: 1.45, color: '#0f1720', background: '#fff', resize: 'none', fontFamily: 'inherit' }}
          />
        ) : (
          <div style={{ overflowY: 'auto', padding: '14px 18px', fontSize: 15, color: '#1d2a36', lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{text}</div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '10px 18px 14px', borderTop: '1px solid #e8eef3' }}>
          <button type="button" onClick={() => void copy()} style={{ ...linkButton, fontSize: 14 }}>
            {copied ? <Check size={15} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {edited !== null ? (
            <button type="button" onClick={() => setEdited(null)} style={{ ...linkButton, fontSize: 14, color: '#6b7b88', fontWeight: 700 }}>
              Reset
            </button>
          ) : null}
          <button type="button" onClick={() => setEditing((e) => !e)} style={{ ...linkButton, fontSize: 14, marginLeft: 'auto' }}>
            {editing ? 'Done' : 'Edit'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const share = () => guard(() => void shareNow());
  const shareNow = async () => {
    try {
      await navigator.share({ text });
    } catch {
      // Cancelled, or sharing isn't available: nothing to do.
    }
  };

  const subTitles: Record<Exclude<OutreachView, 'main'>, string> = { group: 'Group text', one: 'Text one by one' };

  if (view !== 'main') {
    return (
      <Modal title={subTitles[view]} subtitle={founderLeague ? (kind === 'last-call' ? `${tournament.fullName} · Last call` : tournament.fullName) : <><span style={{ fontSize: 15 }}><TournamentNameInline id={tournament.id} fallback={tournament.fullName} white noThe /></span>{kind === 'last-call' ? ' · Last call' : null}</>} onBack={() => setView('main')} showLogo={showLogo} headerBg={headerBg} logo={logo} onClose={onClose} compact>
        {outreach.error && outreach.status ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{outreach.error}</div> : null}
        {view === 'group' ? <GroupTextView<S> outreach={outreach} message={text} onSession={onSession} onOneByOne={() => { setMode('one'); setView('one'); }} /> : null}
        {view === 'one' ? <OneByOneView<S> outreach={outreach} message={text} onSession={onSession} /> : null}
        {confirmDialog}
      </Modal>
    );
  }

  return (
    <Modal title="Message Your Pool" showLogo={showLogo} headerBg={headerBg} logo={logo} onClose={onClose} compact>
      <div role="tablist" aria-label="Which message" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 4, borderRadius: 12, background: '#eef2f6' }}>
        {([['open', 'Picks are open'], ['last-call', 'Last call ⏰']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={kind === value}
            onClick={() => setKind(value)}
            style={{ border: 'none', borderRadius: 9, padding: '8px 6px', background: kind === value ? '#fff' : 'transparent', color: kind === value ? '#173b63' : '#5b6b79', fontSize: 13.5, fontWeight: 800, cursor: 'pointer', boxShadow: kind === value ? '0 1px 4px rgba(15,39,68,0.15)' : 'none', fontFamily: 'inherit' }}
          >
            {label}
          </button>
        ))}
      </div>
      <div style={{ border: '1px solid #e2e9ef', borderRadius: 14, background: '#f7fafc', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ minWidth: 0, display: 'grid', gap: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#5b6b79', whiteSpace: 'nowrap' }}>{tournament.label.toUpperCase()}</div>
          </div>
          <div style={{ display: 'flex', gap: 14 }}>
            {edited !== null ? (
              <button type="button" onClick={() => setEdited(null)} style={{ ...linkButton, color: '#6b7b88', fontWeight: 700 }}>
                Reset
              </button>
            ) : null}
            <button type="button" onClick={() => void copy()} style={linkButton}>
              {copied ? <Check size={14} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {canShare ? (
              <button type="button" onClick={() => void share()} style={linkButton}>
                <Share2 size={13} />
                Share
              </button>
            ) : null}
            <button type="button" onClick={() => { setEditing(true); setFullOpen(true); }} style={linkButton}>
              Edit
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => { setEditing(false); setFullOpen(true); }}
          aria-label="Open the message to copy or edit it"
          style={{ textAlign: 'left', background: '#fff', border: '1px solid #e2e9ef', borderRadius: 10, padding: '8px 10px', fontSize: 13.5, color: '#1d2a36', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', cursor: 'pointer', fontFamily: 'inherit' }}
        >
          {/* Blank lines are drawn shorter here so the whole message fits; the text itself is unchanged. */}
          {text.split('\n').map((line, i) => (line.trim() ? <span key={i} style={{ display: 'block' }}>{line}</span> : <span key={i} aria-hidden style={{ display: 'block', height: 7 }} />))}
        </button>
      </div>

      {outreach.error && outreach.status ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{outreach.error}</div> : null}
      <OutreachCards outreach={outreach} mode={mode} onMode={setMode} onView={openView} />
      {fullMessage}
      {confirmDialog}
    </Modal>
  );
}
