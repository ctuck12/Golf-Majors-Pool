'use client';

import { useState } from 'react';
import { CalendarOff } from 'lucide-react';
import { excludedEventMessage, type SeasonEventStatus } from './lib/season-events';
import type { TournamentId } from './pool-data';
import type { PoolPage } from './pool-page-state';
import { TournamentWordmark } from './tournament-wordmark';

// Shown in a tournament's tab (Standings and My Entries) in place of its leaderboard or pick sheet
// when the league isn't playing that event: one quiet card that says why, so the tab doesn't look
// broken or empty. The commissioner also gets the one action that applies (un-skip, while the
// event's picks haven't locked).
export function ExcludedEventCard({ p, tournamentId, season, status }: { p: PoolPage; tournamentId: TournamentId; season: number; status: SeasonEventStatus }) {
  const { pool, isMobile, setTournamentSkipped, seasonEventBusy, eventLocked } = p;
  const [error, setError] = useState('');
  const message = excludedEventMessage({ status, tid: tournamentId, season, leagueName: pool?.name ?? 'Your league', events: pool?.seasonEvents });
  const isCommissioner = pool?.role === 'commissioner';
  const locked = eventLocked(tournamentId, season);
  const busy = seasonEventBusy === `${tournamentId}:${season}`;
  const tag = status === 'skipped' ? 'Skipped' : 'Before league start';

  return (
    <main style={{ marginTop: isMobile ? 8 : 24 }}>
      <section
        style={{
          background: '#fff',
          borderRadius: 20,
          padding: isMobile ? '26px 18px 22px' : '40px 36px 34px',
          boxShadow: '0 18px 40px rgba(9, 34, 51, 0.08)',
          display: 'grid',
          justifyItems: 'center',
          textAlign: 'center',
          gap: 12,
          maxWidth: 640,
          margin: '0 auto',
        }}
      >
        <div style={{ opacity: 0.45, filter: 'grayscale(1)' }}>
          <TournamentWordmark id={tournamentId} width={isMobile ? 180 : 220} height={isMobile ? 54 : 64} alt="" />
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 999, padding: '4px 11px', background: '#eef2f5', color: '#5b6b79', fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
          <CalendarOff size={13} />
          {tag} · {season}
        </span>
        <div style={{ fontSize: isMobile ? 19 : 22, fontWeight: 900, color: '#0f1720', lineHeight: 1.25 }}>{message.title}</div>
        <div style={{ fontSize: isMobile ? 14 : 15, color: '#3d4b58', lineHeight: 1.5, maxWidth: 460 }}>{message.body}</div>
        {isCommissioner && status === 'skipped' ? (
          locked ? (
            <div style={{ fontSize: 12.5, color: '#8a99a6', marginTop: 2 }}>Picks for it have locked, so this is set for the season.</div>
          ) : (
            <div style={{ display: 'grid', justifyItems: 'center', gap: 6, marginTop: 4 }}>
              <button
                type="button"
                disabled={busy}
                onClick={async () => setError(await setTournamentSkipped(tournamentId, season, false))}
                style={{ border: 'none', borderRadius: 12, padding: '11px 20px', background: '#173b63', color: '#fff', fontSize: 14, fontWeight: 800, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
              >
                {busy ? 'Saving…' : 'Play it after all'}
              </button>
              <div style={{ fontSize: 12, color: '#8a99a6' }}>Commissioner only · you can change this until picks lock</div>
              {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
            </div>
          )
        ) : null}
      </section>
    </main>
  );
}
