'use client';

import { useRef, useState } from 'react';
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
  tournaments,
  initialTournamentId,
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
  onClose,
}: {
  tournaments: PoolMessageTournament[];
  initialTournamentId: TournamentId;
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
  onClose: () => void;
}) {
  const [tournamentId, setTournamentId] = useState<TournamentId>(initialTournamentId);
  const tournament = tournaments.find((t) => t.id === tournamentId) ?? tournaments[0];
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
  // Edits are kept per tournament until the pop-up closes; switching tournaments shows that one's.
  const [edits, setEdits] = useState<Partial<Record<TournamentId, string>>>({});
  const text = edits[tournament.id] ?? standard;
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
  const sendPush = () => void outreach.sendPush(preview.title, preview.body);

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

  const share = async () => {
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
      <Modal title={subTitles[view]} subtitle={tournament.fullName} onBack={() => setView('main')} showLogo={showLogo} onClose={onClose} compact>
        {outreach.error && outreach.status ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{outreach.error}</div> : null}
        {view === 'group' ? <GroupTextView<S> outreach={outreach} message={text} onSession={onSession} onOneByOne={() => { setMode('one'); setView('one'); }} /> : null}
        {view === 'one' ? <OneByOneView<S> outreach={outreach} message={text} onSession={onSession} /> : null}
        {view === 'notify' ? <NotifyView outreach={outreach} message={text} preview={preview} onSendPush={sendPush} /> : null}
      </Modal>
    );
  }

  return (
    <Modal title="Message Your Pool" showLogo={showLogo} onClose={onClose} compact>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {tournaments.map((t) => {
          const active = t.id === tournament.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTournamentId(t.id)}
              style={{ border: active ? '1.5px solid #173b63' : '1px solid #d7e0e8', background: active ? '#173b63' : '#fff', color: active ? '#fff' : '#0f1720', borderRadius: 999, padding: '7px 12px', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {!tournament.picksOpen ? (
        <div style={{ background: '#fff7e6', border: '1px solid #f3d38b', borderRadius: 12, padding: '10px 12px', fontSize: 13, color: '#5c4310', lineHeight: 1.45 }}>
          Picks aren&apos;t open yet for {tournament.label}. They open once the field is set, usually the Monday of tournament week; send this then.
        </div>
      ) : null}

      <div style={{ border: '1px solid #e2e9ef', borderRadius: 14, background: '#f7fafc', padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#5b6b79' }}>YOUR MESSAGE</div>
          <div style={{ display: 'flex', gap: 14 }}>
            {edits[tournament.id] !== undefined ? (
              <button type="button" onClick={() => setEdits((current) => ({ ...current, [tournament.id]: undefined }))} style={{ ...linkButton, color: '#6b7b88', fontWeight: 700 }}>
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
          <>
            <textarea
              ref={textRef}
              aria-label="Message"
              value={text}
              onChange={(event) => setEdits((current) => ({ ...current, [tournament.id]: event.target.value }))}
              rows={10}
              style={{ width: '100%', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #d7e0e8', padding: '10px 12px', fontSize: 16, lineHeight: 1.45, color: '#0f1720', background: '#fff', resize: 'vertical', fontFamily: 'inherit' }}
            />
            <div style={{ fontSize: 12, color: '#6b7b88', lineHeight: 1.4 }}>
              The entry fee, how to pay and payouts come from your pool settings, and the lock time is in your time zone.
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit message"
            style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', fontSize: 13, color: '#3d4b58', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-line', fontFamily: 'inherit' }}
          >
            {text.replace(/\n{2,}/g, '\n')}
          </button>
        )}
      </div>

      {outreach.error && outreach.status ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{outreach.error}</div> : null}
      <OutreachCards outreach={outreach} mode={mode} onMode={setMode} onView={setView} onSendPush={sendPush} />
    </Modal>
  );
}
