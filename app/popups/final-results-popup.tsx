'use client';

import { useState } from 'react';
import { FOUNDER_POOL_ID, formatPointValue, TOURNAMENTS } from '../pool-data';
import { GmpBadge } from '../gmp-badge';
import { FounderPopupLogo } from '../founder-popup-logo';
import type { PoolPage } from '../pool-page-state';
import { formatMoney } from '@/app/lib/venmo';
import { VenmoMark } from '../venmo-mark';

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

// The full tournament names in this pop-up's header (leagues other than the founder league).
function HeaderName({ id, fallback, size }: { id: string; fallback: string; size: number }) {
  const style = { fontSize: size, fontWeight: 900, lineHeight: 1.15, color: '#fff', whiteSpace: 'nowrap' as const };
  if (id === 'us-open') return <div style={style}><span style={{ color: '#0a2a5c' }}>US</span>Open</div>;
  const names: Record<string, string> = { players: 'Players Championship', masters: 'Masters Tournament', pga: 'PGA Championship', open: 'The Open' };
  return <div style={style}>{names[id] ?? fallback}</div>;
}
const LATER_MS = 12 * 60 * 60 * 1000;
const laterKey = (poolId: string, tournamentId: string, year: string) => `gmp-results-later:${poolId}:${tournamentId}:${year}`;

function snoozedUntil(key: string) {
  try {
    return Number(localStorage.getItem(key) ?? 0) || 0;
  } catch {
    return 0;
  }
}

// Commissioners only: when a tournament is final and its winners haven't all been paid, this pops up
// with who placed and a Pay Winners button. "Later" hides it for 12 hours; once every winner is paid
// (from Pay Winners) it stops for good, along with the Pay Winners button under the tournament name.
export function FinalResultsPopup({ p }: { p: PoolPage }) {
  const { pool, selectedTournament, standings, standingsMeta, showPayWinnersPrompt, payWinnersOpen, setPayWinnersOpen, isMobile, headerBg } = p;
  const payouts = p.selectedTournamentPayouts;
  const key = laterKey(pool?.id ?? '', selectedTournament, standingsMeta?.year ?? '');
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [openedAt] = useState(() => Date.now());

  if (!showPayWinnersPrompt || payWinnersOpen || !pool || pool.role !== 'commissioner') return null;
  if (hiddenKeys.has(key) || snoozedUntil(key) > openedAt) return null;

  const venmoOn = pool.venmoEnabled !== false;
  const amounts = [payouts?.first ?? 0, payouts?.second ?? 0, payouts?.third ?? 0];
  const placed = standings.filter((entry) => entry.place >= 1 && entry.place <= 3);
  const paid = new Set((pool.payoutsSent?.[selectedTournament] ?? []).map((sent) => sent.place));
  const name = TOURNAMENTS.find((t) => t.id === selectedTournament)?.name ?? 'The tournament';

  const hide = (snooze: boolean) => {
    if (snooze) {
      try {
        localStorage.setItem(key, String(Date.now() + LATER_MS));
      } catch {
        // Private mode: it just hides until the app is reopened.
      }
    }
    setHiddenKeys((current) => new Set(current).add(key));
  };

  return (
    <div
      onClick={() => hide(true)}
      style={{ position: 'fixed', inset: 0, zIndex: 1040, background: 'rgba(9,22,38,0.55)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        role="dialog"
        aria-label={`${name} final results`}
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(420px, 100%)', background: '#fff', borderRadius: 22, overflow: 'hidden', boxShadow: '0 24px 60px rgba(9,34,51,0.4)' }}
      >
        <div style={{ background: headerBg, color: '#fff', padding: isMobile ? '16px 16px 14px' : '20px 22px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 6, justifyItems: 'start' }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' }}>Final results</div>
            {pool.id === FOUNDER_POOL_ID
              ? <FounderPopupLogo id={selectedTournament} isMobile={isMobile} align="left" />
              : <HeaderName id={selectedTournament} fallback={name} size={isMobile ? (selectedTournament === 'open' || selectedTournament === 'us-open' ? 22 : 19) : 22} />}
          </div>
          <GmpBadge height={isMobile ? 44 : 50} style={{ margin: '-6px 0' }} />
        </div>
        <div style={{ padding: isMobile ? 16 : 20, display: 'grid', gap: 10 }}>
          {placed.map((entry) => (
            <div key={entry.id} style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid #dce5ee', borderRadius: 14, padding: '10px 12px', background: entry.place === 1 ? '#fffaf0' : '#fff' }}>
              <span style={{ fontSize: 26, lineHeight: 1 }}>{MEDALS[entry.place]}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 900, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.name}</div>
                <div style={{ fontSize: 12.5, color: '#6b7b88', fontWeight: 600 }}>{formatPointValue(entry.rosterPoints)} pts</div>
              </div>
              {amounts[entry.place - 1] > 0 ? (
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 17, fontWeight: 900, color: '#0f7a3d', fontVariantNumeric: 'tabular-nums' }}>{formatMoney(amounts[entry.place - 1])}</div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: paid.has(entry.place) ? '#0f7a3d' : '#b07d1a', textTransform: 'uppercase' }}>{paid.has(entry.place) ? 'Paid' : 'Not paid yet'}</div>
                </div>
              ) : null}
            </div>
          ))}
          <button
            type="button"
            onClick={() => { hide(false); setPayWinnersOpen(true); }}
            style={{ marginTop: 4, border: 'none', borderRadius: 14, padding: '13px 16px', background: venmoOn ? '#008CFF' : '#173b63', color: '#fff', fontSize: 16, fontWeight: 900, cursor: 'pointer', boxShadow: venmoOn ? '0 8px 18px rgba(0,140,255,0.28)' : '0 8px 18px rgba(23,59,99,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            {venmoOn ? <>Pay Winners on <VenmoMark height="0.85em" /></> : 'Mark Winners Paid'}
          </button>
          <button type="button" onClick={() => hide(true)} style={{ border: 'none', background: 'none', color: '#4b5d70', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: 6 }}>
            Later
          </button>
          <div style={{ fontSize: 12, color: '#6b7b88', textAlign: 'center', lineHeight: 1.4 }}>
            Only you see this. It goes away once every winner is paid.
          </div>
        </div>
      </div>
    </div>
  );
}
