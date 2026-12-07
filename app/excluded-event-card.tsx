'use client';

import { useState } from 'react';
import { CalendarX2, SkipForward } from 'lucide-react';
import { excludedEventMessage, type SeasonEventStatus } from './lib/season-events';
import { FOUNDER_POOL_ID, TOURNAMENT_CARD_LOGOS, TOURNAMENTS, type TournamentId } from './pool-data';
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
  const isFounder = pool?.id === FOUNDER_POOL_ID;
  // Same event art as the tab's "begins on…" card (founder-only art swapped the same way).
  const cardArt = !isFounder && tournamentId === 'masters' ? '/azalea-card.png' : !isFounder && tournamentId === 'open' ? '/open-card-plain.png' : TOURNAMENT_CARD_LOGOS[tournamentId];
  const artH = isMobile ? 220 : 260;
  // Skipped (the league chose not to play it) reads amber; Missed (it teed off before the league
  // started) reads blue.
  const badge = status === 'skipped'
    ? { label: 'Skipped', bg: 'linear-gradient(135deg, #fff7e8 0%, #ffe9c7 100%)', color: '#9a5208', border: '#f6d39c', shadow: 'rgba(214, 140, 30, 0.16)' }
    : { label: 'Missed', bg: 'linear-gradient(135deg, #eef5fd 0%, #dbe9f8 100%)', color: '#1d4f80', border: '#bcd4ee', shadow: 'rgba(29, 79, 128, 0.14)' };
  const BadgeIcon = status === 'skipped' ? SkipForward : CalendarX2;
  const isOpen = tournamentId === 'open';
  const mutedText = isOpen ? '#3a2f12' : '#607282';
  const fullName = TOURNAMENTS.find((t) => t.id === tournamentId)?.fullName ?? tournamentId;

  return (
    <main style={{ marginTop: isMobile ? 8 : 24 }}>
      <section
        style={{
          // The Open keeps its gold card, like its tab does when it's played.
          background: isOpen ? '#F4BC41' : '#fff',
          borderRadius: 20,
          padding: isSmallMobile ? 12 : isMobile ? 14 : 22,
          boxShadow: '0 18px 40px rgba(9, 34, 51, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: isSmallMobile ? 17 : isMobile ? 21 : 30, fontWeight: 800, color: '#0f1720', lineHeight: 1.15 }}>{fullName}</h2>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: isMobile ? 11.5 : 12.5,
              fontWeight: 800,
              letterSpacing: 0.6,
              textTransform: 'uppercase',
              borderRadius: 999,
              padding: isMobile ? '5px 11px 5px 9px' : '6px 13px 6px 11px',
              whiteSpace: 'nowrap',
              background: isOpen ? '#fffaf0' : badge.bg,
              color: badge.color,
              border: `1px solid ${badge.border}`,
              boxShadow: `0 4px 12px ${badge.shadow}`,
            }}
          >
            <BadgeIcon size={isMobile ? 13 : 14} strokeWidth={2.6} />
            {badge.label}
            <span style={{ opacity: 0.45 }}>·</span>
            {season}
          </span>
        </div>
        <div
          style={{
            marginTop: isMobile ? 14 : 28,
            display: 'grid',
            gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(240px, 320px) minmax(0, 1fr)',
            gap: isMobile ? 14 : 28,
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: artH }}>
            {cardArt ? (
              <img
                src={cardArt}
                alt={fullName}
                style={{
                  maxWidth: '100%',
                  height: artH * (tournamentId === 'pga' ? 0.86 : tournamentId === 'us-open' ? 0.9 : 1),
                  objectFit: 'contain',
                  display: 'block',
                  transform: tournamentId === 'players' ? 'translateY(10px) scale(1.12)' : tournamentId === 'open' ? 'scale(1.18)' : tournamentId === 'masters' && !isFounder ? 'scale(0.7)' : undefined,
                }}
              />
            ) : (
              <TournamentWordmark id={tournamentId} width={isMobile ? 160 : 220} height={isMobile ? 48 : 64} alt="" />
            )}
          </div>
          <div style={{ color: '#0f1720', fontSize: isMobile ? 14 : 17, lineHeight: 1.55 }}>
            <div style={{ fontSize: isMobile ? 15 : 20, fontWeight: 700 }}>{message.title}</div>
            <div style={{ marginTop: 8 }}>{message.body}</div>
            {isCommissioner && status === 'skipped' ? (
              locked ? (
                <div style={{ marginTop: 14, fontSize: 13, color: mutedText }}>Picks for it have locked, so this is set for the season.</div>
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
                  <span style={{ fontSize: 12.5, color: mutedText, lineHeight: 1.4 }}>You can change this until picks lock.</span>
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
