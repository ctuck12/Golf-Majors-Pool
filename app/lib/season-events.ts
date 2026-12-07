// Which of a season's five tournaments a league plays. Pure data and helpers, used by both the app
// screens and the server.
//
// Every league plays every tournament unless the league has a row in league_season_events for it:
//   - 'before_start': the league was created after that event's picks locked (set when the league is
//     created, and backfilled once for older leagues). Fixed: it can't be played.
//   - 'skipped': the commissioner chose not to play it this season. Can be changed until that event's
//     picks lock; after that it's fixed (the app admin can still change it).
// An excluded event gets no picks, entry fees, reminders or notifications, and doesn't count in the
// season standings, the season championship or the Hall of Champions.

import { effectiveLockTime, getTournamentMeta, POOL_SEASONS, TOURNAMENT_KEYS, type TournamentKey } from './tournament-config';

export type SeasonEventStatus = 'skipped' | 'before_start';

// season -> tournament -> status. Only excluded events are listed; anything missing is played.
export type SeasonEvents = Record<number, Partial<Record<TournamentKey, SeasonEventStatus>>>;

export const EVENT_NAMES: Record<TournamentKey, string> = {
  players: 'The Players',
  masters: 'the Masters',
  pga: 'the PGA Championship',
  'us-open': 'the U.S. Open',
  open: 'The Open',
};

// "The Players" / "The Masters" at the start of a sentence.
export function eventName(tid: string, startOfSentence = false) {
  const name = EVENT_NAMES[tid as TournamentKey] ?? tid;
  return startOfSentence ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

export function isSeasonEventStatus(value: unknown): value is SeasonEventStatus {
  return value === 'skipped' || value === 'before_start';
}

export function eventStatus(events: SeasonEvents | null | undefined, tid: string, season: number): SeasonEventStatus | null {
  return events?.[season]?.[tid as TournamentKey] ?? null;
}

export function isExcluded(events: SeasonEvents | null | undefined, tid: string, season: number) {
  return eventStatus(events, tid, season) !== null;
}

// The tournaments the league plays in a season, in order.
export function playedTournaments(events: SeasonEvents | null | undefined, season: number): TournamentKey[] {
  return TOURNAMENT_KEYS.filter((tid) => !isExcluded(events, tid, season));
}

// The first event of the season the league was around for (null when it started after the last one,
// or when it was around all season).
export function leagueStartTournament(events: SeasonEvents | null | undefined, season: number): TournamentKey | null {
  const before = TOURNAMENT_KEYS.filter((tid) => eventStatus(events, tid, season) === 'before_start');
  if (before.length === 0) return null;
  return TOURNAMENT_KEYS.find((tid) => eventStatus(events, tid, season) !== 'before_start') ?? null;
}

// When an event's picks lock (a commissioner's lock-time override for that week counts).
export function eventLockMs(tid: string, season: number, override?: string): number | null {
  const lock = effectiveLockTime(override, getTournamentMeta(tid, season)?.lockAtUtc);
  if (!lock) return null;
  const ms = Date.parse(lock);
  return Number.isNaN(ms) ? null : ms;
}

// Every scheduled event whose picks had already locked at `at` (for a league created then: those
// were played before it existed, including all of an earlier season's).
export function eventsLockedAt(at: Date): { season: number; tournamentId: TournamentKey }[] {
  return POOL_SEASONS.flatMap((season) =>
    TOURNAMENT_KEYS.filter((tid) => {
      const lock = eventLockMs(tid, season);
      return lock !== null && lock <= at.getTime();
    }).map((tournamentId) => ({ season, tournamentId })),
  );
}

// A member who joined after an event's picks locked never had the chance to play it.
export function joinedAfterEvent(joinedAt: string | null | undefined, tid: string, season: number) {
  if (!joinedAt) return false;
  const lock = eventLockMs(tid, season);
  const joined = Date.parse(joinedAt);
  return lock !== null && !Number.isNaN(joined) && joined > lock;
}

// "Birdie Brothers'" / "Sam's".
function possessive(name: string) {
  return /s$/i.test(name.trim()) ? `${name}'` : `${name}'s`;
}

// The line shown in place of an excluded event's leaderboard.
export function excludedEventMessage(input: { status: SeasonEventStatus; tid: string; season: number; leagueName: string; events: SeasonEvents | null | undefined }) {
  const name = eventName(input.tid);
  if (input.status === 'skipped') {
    return {
      title: 'Skipped this season',
      body: `${input.leagueName} isn't playing ${name} in ${input.season}. There are no picks or entry fee for it, and it doesn't count toward the season standings.`,
    };
  }
  const start = leagueStartTournament(input.events, input.season);
  if (!start) {
    return {
      title: `Before ${input.leagueName} started`,
      body: `Your league started after the ${input.season} season, so ${name} ${input.season} isn't part of its history. Your first season is ${input.season + 1}.`,
    };
  }
  return {
    title: `Not part of ${possessive(input.leagueName)} ${input.season} season`,
    body: `Your league started with ${eventName(start)}, after ${name} had already teed off. Season standings count from ${eventName(start)} on.`,
  };
}
