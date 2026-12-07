'use client';

import { useState } from 'react';
import { eventName, eventStatus, leagueStartTournament, playedTournaments } from './lib/season-events';
import { TOURNAMENTS, type TournamentId } from './pool-data';
import type { PoolPage } from './pool-page-state';
import { TournamentWordmark } from './tournament-wordmark';
import { Modal } from './venmo-ui';

// Commissioner tool: "Tournaments this season". One row per major in order, each with the one thing
// that can be done to it: skip it, play it after all, or nothing (its picks have locked, or it teed
// off before the league started). The server enforces the same rules.
export function SeasonEventsModal({ p, onClose }: { p: PoolPage; onClose: () => void }) {
  const { pool, setTournamentSkipped, seasonEventBusy, eventLocked, sessionFlags } = p;
  const [error, setError] = useState('');
  const season = pool?.poolSeason ?? new Date().getFullYear();
  const events = pool?.seasonEvents;
  const played = playedTournaments(events, season).length;
  const start = leagueStartTournament(events, season);
  const isAppAdmin = sessionFlags.isAppAdmin;

  return (
    <Modal compact title={`${season} Tournaments`} subtitle={`${pool?.name ?? 'Your league'} plays ${played} of 5`} onClose={onClose}>
      <div style={{ fontSize: 13, color: '#5b6b79', lineHeight: 1.5 }}>
        Skip a major your league isn&apos;t playing. A skipped major has no picks, entry fee or reminders and doesn&apos;t count toward the season standings. You can change it until its picks lock.
      </div>
      <div style={{ border: '1px solid #e2e9ef', borderRadius: 14, overflow: 'hidden' }}>
        {TOURNAMENTS.map((t, index) => {
          const tid = t.id as TournamentId;
          const status = eventStatus(events, tid, season);
          const locked = eventLocked(tid, season);
          const busy = seasonEventBusy === `${tid}:${season}`;
          // The app admin can fix a mistake at any time; a commissioner only before picks lock.
          const canChange = isAppAdmin || (!locked && status !== 'before_start');
          const label = status === 'skipped' ? 'Skipped' : status === 'before_start' ? 'Before start' : 'Playing';
          const pill = status === null
            ? { bg: '#eaf6ef', fg: '#1f7a46' }
            : { bg: '#eef2f5', fg: '#5b6b79' };
          return (
            <div key={tid} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderTop: index ? '1px solid #edf1f5' : 'none', background: status ? '#fafbfc' : '#fff' }}>
              <span style={{ width: 84, height: 34, flexShrink: 0, display: 'flex', alignItems: 'center', opacity: status ? 0.35 : 1, filter: status ? 'grayscale(1)' : undefined }}>
                <TournamentWordmark id={tid} alt={t.name} width={84} height={30} />
              </span>
              <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                <span style={{ justifySelf: 'start', borderRadius: 999, padding: '2px 9px', background: pill.bg, color: pill.fg, fontSize: 11, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{label}</span>
                {locked && status !== 'before_start' ? <span style={{ fontSize: 11.5, color: '#8a99a6' }}>Picks locked</span> : null}
              </span>
              {canChange && status !== 'before_start' ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => setError(await setTournamentSkipped(tid, season, status !== 'skipped'))}
                  style={{
                    flexShrink: 0,
                    borderRadius: 10,
                    padding: '7px 12px',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: busy ? 'default' : 'pointer',
                    opacity: busy ? 0.6 : 1,
                    border: status === 'skipped' ? 'none' : '1px solid #cfd8e3',
                    background: status === 'skipped' ? '#173b63' : '#fff',
                    color: status === 'skipped' ? '#fff' : '#173b63',
                  }}
                >
                  {busy ? '…' : status === 'skipped' ? 'Play' : 'Skip'}
                </button>
              ) : canChange && status === 'before_start' ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => setError(await setTournamentSkipped(tid, season, false))}
                  style={{ flexShrink: 0, borderRadius: 10, padding: '7px 12px', fontSize: 12, fontWeight: 800, border: '1px dashed #9fb3c8', background: '#fff', color: '#173b63', cursor: 'pointer' }}
                >
                  Admin: add
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      {start ? (
        <div style={{ fontSize: 12.5, color: '#6b7b88', lineHeight: 1.45 }}>
          Your league started with {eventName(start, true)}. Majors that teed off before then aren&apos;t part of your {season} season.
        </div>
      ) : null}
      {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
    </Modal>
  );
}
