'use client';

import { useState } from 'react';
import { eventName, eventStatus, leagueStartTournament, playedTournaments } from './lib/season-events';
import { TOURNAMENTS, type TournamentId } from './pool-data';
import type { PoolPage } from './pool-page-state';
import { TournamentWordmark } from './tournament-wordmark';
import { Modal } from './venmo-ui';

// Commissioner tool: "Tournaments this season". One row per major in order, each with a
// "Playing | Skipped" switch (Playing by default). The switch is disabled once the major's picks
// lock; a major that teed off before the league started just says so. The server enforces the
// same rules.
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
        Every major is played unless you skip it. A skipped major has no picks, entry fee or reminders and doesn&apos;t count toward the season standings. You can change it until its picks lock.
      </div>
      <div style={{ border: '1px solid #e2e9ef', borderRadius: 14, overflow: 'hidden' }}>
        {TOURNAMENTS.map((t, index) => {
          const tid = t.id as TournamentId;
          const status = eventStatus(events, tid, season);
          const locked = eventLocked(tid, season);
          const busy = seasonEventBusy === `${tid}:${season}`;
          // The app admin can fix a mistake at any time; a commissioner only before picks lock.
          const canChange = isAppAdmin || (!locked && status !== 'before_start');
          return (
            <div key={tid} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderTop: index ? '1px solid #edf1f5' : 'none' }}>
              <span style={{ width: 84, height: 34, flexShrink: 0, display: 'flex', alignItems: 'center', opacity: status ? 0.4 : 1, filter: status ? 'grayscale(1)' : undefined }}>
                <TournamentWordmark id={tid} alt={t.name} width={84} height={30} />
              </span>
              <span style={{ flex: 1 }} />
              {status === 'before_start' ? (
                <span style={{ display: 'grid', justifyItems: 'end', gap: 3 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#6b7b88' }}>Before start</span>
                  {canChange ? (
                    <button type="button" disabled={busy} onClick={async () => setError(await setTournamentSkipped(tid, season, false))} style={{ border: 'none', background: 'none', padding: 0, fontSize: 12, fontWeight: 700, color: '#315f95', cursor: 'pointer', fontFamily: 'inherit' }}>
                      {busy ? 'Saving…' : 'Add it (app admin)'}
                    </button>
                  ) : null}
                </span>
              ) : (
                <span style={{ display: 'grid', justifyItems: 'end', gap: 3 }}>
                  <PlayingSkipped
                    skipped={status === 'skipped'}
                    disabled={!canChange || busy}
                    label={t.name}
                    onChange={async (skipped) => setError(await setTournamentSkipped(tid, season, skipped))}
                  />
                  {locked ? <span style={{ fontSize: 11.5, color: '#8a99a6' }}>Picks locked</span> : null}
                </span>
              )}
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

// "Playing | Skipped", styled like the app's other two-way switches (Message Your Pool, Payouts).
function PlayingSkipped({ skipped, disabled, label, onChange }: { skipped: boolean; disabled: boolean; label: string; onChange: (skipped: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label={`${label} this season`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: 168, background: '#eef3f7', borderRadius: 12, padding: 3, gap: 3, opacity: disabled ? 0.55 : 1 }}>
      {([[false, 'Playing'], [true, 'Skipped']] as const).map(([value, text]) => {
        const active = value === skipped;
        return (
          <button
            key={text}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => { if (!active) onChange(value); }}
            style={{ border: 'none', borderRadius: 9, padding: '7px 6px', background: active ? '#fff' : 'transparent', boxShadow: active ? '0 1px 4px rgba(9,34,51,0.15)' : 'none', color: active ? (value ? '#4b5d70' : '#1f7a46') : '#5b6b79', fontSize: 13, fontWeight: 800, cursor: disabled ? 'default' : 'pointer', fontFamily: 'inherit' }}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
