'use client';

import { useState } from 'react';
import { excludedEventMessage, type SeasonEventStatus } from './lib/season-events';
import { TOURNAMENTS, type TournamentId } from './pool-data';
import type { PoolPage } from './pool-page-state';
import { TournamentWordmark } from './tournament-wordmark';

// Shown in a tournament's tab (Standings and My Entries) in place of its leaderboard or pick sheet
// when the league isn't playing that event: one card that says why, laid out like the tab's
// "begins on…" card (same heading, body text and button), so the tab doesn't look broken or
// empty. The commissioner also gets the one action that applies (un-skip, while the event's picks
// haven't locked).
export function ExcludedEventCard({ p, tournamentId, season, status }: { p: PoolPage; tournamentId: TournamentId; season: number; status: SeasonEventStatus }) {
  const { pool, isMobile, isSmallMobile, setTournamentSkipped, seasonEventBusy, eventLocked } = p;
  const [error, setError] = useState('');
  const message = excludedEventMessage({ status, tid: tournamentId, season, leagueName: pool?.name ?? 'Your league', events: pool?.seasonEvents });
  const isCommissioner = pool?.role === 'commissioner';
  const locked = eventLocked(tournamentId, season);
  const busy = seasonEventBusy === `${tournamentId}:${season}`;
  const fullName = TOURNAMENTS.find((t) => t.id === tournamentId)?.fullName ?? tournamentId;

  return (
    <main style={{ marginTop: isMobile ? 8 : 24 }}>
      <section
        style={{
          background: '#fff',
          borderRadius: 20,
          padding: isSmallMobile ? 12 : isMobile ? 14 : 22,
          boxShadow: '0 18px 40px rgba(9, 34, 51, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: isSmallMobile ? 17 : isMobile ? 21 : 30, fontWeight: 800, color: '#0f1720', lineHeight: 1.15 }}>{fullName}</h2>
          <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '4px 10px', background: '#eef2f5', color: '#4b5d70', whiteSpace: 'nowrap' }}>
            {status === 'skipped' ? 'Skipped' : 'Before league start'} · {season}
          </span>
        </div>
        <div
          style={{
            marginTop: isMobile ? 14 : 28,
            display: 'grid',
            gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(240px, 320px) minmax(0, 1fr)',
            gap: isMobile ? 14 : 28,
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', padding: isMobile ? '10px 0 4px' : '16px 0', opacity: 0.4, filter: 'grayscale(1)' }}>
            <TournamentWordmark id={tournamentId} width={isMobile ? 160 : 220} height={isMobile ? 48 : 64} alt="" />
          </div>
          <div style={{ color: '#0f1720', fontSize: isMobile ? 14 : 17, lineHeight: 1.55 }}>
            <div style={{ fontSize: isMobile ? 15 : 20, fontWeight: 700 }}>{message.title}</div>
            <div style={{ marginTop: 8 }}>{message.body}</div>
            {isCommissioner && status === 'skipped' ? (
              locked ? (
                <div style={{ marginTop: 14, fontSize: 13, color: '#607282' }}>Picks for it have locked, so this is set for the season.</div>
              ) : (
                <div style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => setError(await setTournamentSkipped(tournamentId, season, false))}
                    style={{ border: 'none', borderRadius: 16, padding: isMobile ? '10px 16px' : '11px 18px', background: '#173b63', color: '#fff', fontSize: 14, fontWeight: 900, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
                  >
                    {busy ? 'Saving…' : 'Play it after all'}
                  </button>
                  <span style={{ fontSize: 12.5, color: '#607282', lineHeight: 1.4 }}>You can change this until picks lock.</span>
                </div>
              )
            ) : null}
            {error ? <div style={{ marginTop: 8, fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
          </div>
        </div>
      </section>
    </main>
  );
}
