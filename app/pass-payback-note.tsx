'use client';

import { RotateCcw } from 'lucide-react';
import type { PassPayback, TournamentId } from './lib/pool-store-shared';
import { formatMoney } from './lib/venmo';

// Tells the commissioner, in plain words, that the season pass they paid for comes back to them
// out of the tournament pots: how much, from which tournaments (only the ones the league plays),
// and that payouts already account for it. Shown on Entry Fees and Payouts.
export function PassPaybackNote({
  payback,
  leagueName,
  tournaments,
  current,
}: {
  payback: PassPayback | null | undefined;
  leagueName: string;
  tournaments: { id: TournamentId; label: string }[];
  // The tournament the modal is about, highlighted in the list.
  current?: TournamentId;
}) {
  if (!payback) return null;
  const played = tournaments.filter((t) => payback.shares[t.id] !== undefined);
  const notPlayed = tournaments.filter((t) => payback.shares[t.id] === undefined);
  if (!played.length) return null;
  const total = played.reduce((sum, t) => sum + (payback.shares[t.id] ?? 0), 0);
  const roundedUp = total > payback.paid + 0.001;
  const amounts = played.map((t) => payback.shares[t.id] ?? 0);
  const even = amounts.every((a) => a === amounts[0]);

  return (
    <div style={{ background: '#eef6ff', border: '1px solid #c9dcf2', borderRadius: 14, padding: '12px 14px', display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14.5, fontWeight: 800, color: '#173b63' }}>
        <RotateCcw size={16} strokeWidth={2.6} />
        Your season pass is paid back to you
      </div>
      <div style={{ fontSize: 13.5, color: '#2c3e50', lineHeight: 1.5 }}>
        You paid <b>{formatMoney(payback.paid)}</b> for {leagueName}&apos;s {payback.season} season pass. Before winners are paid, it comes out of the pots
        {' '}{even ? <>evenly: <b>{formatMoney(amounts[0])}</b> from each of the <b>{played.length}</b></> : <>of the <b>{played.length}</b></>}{' '}
        {played.length === 1 ? 'tournament' : 'tournaments'} your league plays{roundedUp ? <> ({formatMoney(total)} in all, rounded up to whole dollars)</> : null}.
        Every payout amount already takes it out, so there&apos;s nothing to do.
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {played.map((t) => (
          <span
            key={t.id}
            style={{
              fontSize: 12.5,
              fontWeight: 800,
              borderRadius: 999,
              padding: '4px 10px',
              background: t.id === current ? '#173b63' : '#fff',
              color: t.id === current ? '#fff' : '#173b63',
              border: '1px solid #c9dcf2',
              whiteSpace: 'nowrap',
            }}
          >
            {t.label} {formatMoney(payback.shares[t.id] ?? 0)}
          </span>
        ))}
      </div>
      <div style={{ fontSize: 12, color: '#5b6b79', lineHeight: 1.45 }}>
        {notPlayed.length ? <>Nothing comes out of {notPlayed.map((t) => t.label).join(', ')}, since your league isn&apos;t playing {notPlayed.length === 1 ? 'it' : 'them'}. </> : null}
        If a pot is too small to cover its share, the rest comes out of the next tournament.
      </div>
    </div>
  );
}
