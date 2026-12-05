'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { buildPoolMessage } from './lib/pool-message';
import type { PayoutPlan } from './lib/payout-plan';
import { Modal } from './venmo-ui';
import type { TournamentId } from './lib/pool-store-shared';
import { GroupTextView, NotifyView, OneByOneView, OutreachCards, useOutreach, type OutreachView, type TextMode } from './pool-outreach';

// Commissioner tool: a ready-to-send message for tournament week (lock time, entry fee, Venmo,
// payouts, the link and the league code), filled in from the league's settings. The commissioner
// can tweak it, then send it as an app notification, a text (group or one by one), or both, and
// see who has it. See pool-outreach.tsx.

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
  signOff,
  rosterSize,
  salaryCap,
  onSession,
  showLogo = true,
  headerBg,
  logo,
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
  signOff: string | null;
  rosterSize: number;
  salaryCap: number;
  onSession: (payload: S) => void;
  // The GMP badge in the header (every league but Founders).
  showLogo?: boolean;
  // The header color (the tournament's) and what shows left of the X in place of the GMP badge
  // (the founder league's white tournament logo).
  headerBg?: string;
  logo?: ReactNode;
  onClose: () => void;
}) {
  const timeZone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
  const standard = buildPoolMessage({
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
    signOff,
    rosterSize,
    salaryCap,
  });
  // An edit is kept until the pop-up closes; otherwise the message follows the league's settings.
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? standard;
  const [editing, setEditing] = useState(false);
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
  const outreach = useOutreach(tournament.id);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // The notification is short: phones show a couple of lines.
  const lockText = tournament.lockAtIso
    ? new Date(tournament.lockAtIso).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone })
    : null;
  const preview = tournament.picksOpen
    ? { title: `${leagueName} · Picks are open`, body: `It's ${tournament.fullName} week! Make your picks${lockText ? ` before ${lockText}` : ''}. Tap to see the details.` }
    : { title: leagueName, body: `${tournament.fullName}: a message from your commissioner. Tap to see the details.` };
  // Before picks open, sending asks first (once per pop-up).
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const guard = (action: () => void) => {
    if (tournament.picksOpen || confirmed) action();
    else setPending(() => action);
  };
  const sendPush = () => guard(() => void outreach.sendPush(preview.title, preview.body));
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
      window.setTimeout(() => {
        textRef.current?.select();
        document.execCommand?.('copy');
      }, 0);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const share = () => guard(() => void shareNow());
  const shareNow = async () => {
    try {
      await navigator.share({ text });
    } catch {
      // Cancelled, or sharing isn't available: nothing to do.
    }
  };

  const linkButton = { background: 'none', border: 'none', padding: 0, color: '#2f5f96', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 } as const;
  const subTitles: Record<Exclude<OutreachView, 'main'>, string> = { group: 'Group text', one: 'Text one by one', notify: 'App notification' };

  if (view !== 'main') {
    return (
      <Modal title={subTitles[view]} subtitle={tournament.fullName} onBack={() => setView('main')} showLogo={showLogo} headerBg={headerBg} logo={logo} onClose={onClose} compact>
        {outreach.error && outreach.status ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{outreach.error}</div> : null}
        {view === 'group' ? <GroupTextView<S> outreach={outreach} message={text} onSession={onSession} onOneByOne={() => { setMode('one'); setView('one'); }} /> : null}
        {view === 'one' ? <OneByOneView<S> outreach={outreach} message={text} onSession={onSession} /> : null}
        {view === 'notify' ? <NotifyView outreach={outreach} message={text} preview={preview} onSendPush={sendPush} /> : null}
        {confirmDialog}
      </Modal>
    );
  }

  return (
    <Modal title="Message Your Pool" showLogo={showLogo} headerBg={headerBg} logo={logo} onClose={onClose} compact>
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
            <button type="button" onClick={() => setEditing((e) => !e)} style={linkButton}>
              {editing ? 'Done' : 'Edit'}
            </button>
          </div>
        </div>
        {editing ? (
          <textarea
            ref={textRef}
            aria-label="Message"
            value={text}
            onChange={(event) => setEdited(event.target.value)}
            style={{ width: '100%', height: 96, boxSizing: 'border-box', borderRadius: 10, border: '1px solid #d7e0e8', padding: '8px 10px', fontSize: 16, lineHeight: 1.45, color: '#0f1720', background: '#fff', resize: 'none', fontFamily: 'inherit' }}
          />
        ) : (
          <div
            onClick={() => setEditing(true)}
            style={{ maxHeight: 96, overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', background: '#fff', border: '1px solid #e2e9ef', borderRadius: 10, padding: '8px 10px', fontSize: 13.5, color: '#1d2a36', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', cursor: 'text' }}
          >
            {text}
          </div>
        )}
      </div>

      {outreach.error && outreach.status ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{outreach.error}</div> : null}
      <OutreachCards outreach={outreach} mode={mode} onMode={setMode} onView={openView} onSendPush={sendPush} />
      {confirmDialog}
    </Modal>
  );
}
