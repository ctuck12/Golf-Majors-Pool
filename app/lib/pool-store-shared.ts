import type { PayoutPlan } from './payout-plan';
import type { SeasonEvents } from './season-events';
import { scryptSync } from 'node:crypto';
import { PLAYER_POOL_WITH_PGA_IDS } from './player-pool';

// Constants, types and helpers shared by the Redis and Postgres user-data backends.

export const SESSION_COOKIE_NAME = 'golf-pool-session';
export const DEFAULT_POOL_ID = 'golf-majors-pool';
export const DEFAULT_POOL_JOIN_CODE = 'MAJORS2026';
export const TOURNAMENT_IDS = ['players', 'masters', 'pga', 'us-open', 'open'] as const;

export type TournamentId = (typeof TOURNAMENT_IDS)[number];
export type TournamentPayouts = {
  first: number;
  second: number;
  third: number;
};

export type LeagueRole = 'member' | 'commissioner';

export type PublicUser = {
  id: string;
  email: string;
  displayName: string;
  poolIds: string[];
  rosters: Partial<Record<TournamentId, number[]>>;
  tieBreaks: Partial<Record<TournamentId, number>>;
  rosterSubmittedAt?: Partial<Record<TournamentId, string>>;
  // Venmo username without the @ (null when not added yet), and whether they said they don't use Venmo.
  venmo?: string | null;
  venmoDeclined?: boolean;
  // Mobile number (+15551234567); null until added. Optional: phoneDeclined = they tapped Skip.
  phone?: string | null;
  phoneDeclined?: boolean;
  // App tips: which ones they've seen, and whether tips are off.
  tips?: { off: boolean; seen: string[] };
  // false until a new account enters the code emailed to it (undefined = not tracked, e.g. Redis).
  emailVerified?: boolean;
  pastSeasons?: PastSeasonPicks;
  // A league they were in that its commissioner (or the app admin) deleted: shown once, then cleared.
  leagueDeletedNotice?: string | null;
};

export type PublicPoolEntry = {
  id: string;
  name: string;
  rosters: Partial<Record<TournamentId, number[]>>;
  tieBreaks: Partial<Record<TournamentId, number>>;
  rosterSubmittedAt?: Partial<Record<TournamentId, string>>;
  // The member's Venmo, shown to the league's commissioners only (for paying out winnings).
  venmo?: string | null;
  // Their mobile number (or one the commissioner filled in), commissioners only, for texting the pool.
  phone?: string | null;
  pastSeasons?: PastSeasonPicks;
  // When they joined this league (events that locked before then show "Joined after this event").
  joinedAt?: string;
};

// rosters / tieBreaks / rosterSubmittedAt above are each tournament's CURRENT season (the event
// picks are being made for, or the one being played). Earlier seasons' picks are here by year.
export type PastSeasonPicks = Record<number, {
  rosters: Partial<Record<TournamentId, number[]>>;
  tieBreaks: Partial<Record<TournamentId, number>>;
}>;

export type PoolAnnouncement = { id: string; title: string; body: string; sentAt: string; fromName: string | null };

export type PublicPool = {
  id: string;
  name: string;
  joinCode: string;
  lineupLocks: Partial<Record<TournamentId, boolean>>;
  picksOpen: Partial<Record<TournamentId, boolean>>;
  payouts: Partial<Record<TournamentId, TournamentPayouts>>;
  winnerScores: Partial<Record<TournamentId, number>>;
  // Entry fee per tournament, set by the league's commissioners.
  entryFees?: Partial<Record<TournamentId, number>>;
  // How the league splits the pot (null: the commissioner types in amounts per tournament).
  payoutPlan?: PayoutPlan | null;
  // Per tournament: the event the payouts are for, its entries and pot, and whether the
  // commissioner typed the amounts in (manual) rather than the plan working them out.
  payoutInfo?: Partial<Record<TournamentId, PayoutInfo>>;
  // Commissioners: this season's pass cost and the planned payback from each tournament the league
  // plays (whole dollars; the actual share can be smaller when a pot is, and the rest rolls on).
  passPayback?: PassPayback;
  // How to pay the entry fee when it isn't through the commissioner's Venmo.
  paymentNote?: string | null;
  // The season championship's buy-in and payout plan for the current season (null unless the league
  // is running a season-long pool this season).
  seasonFee?: number | null;
  seasonPayoutPlan?: PayoutPlan | null;
  // The current pool season, and each season's answer to "running a season-long pool?" (a season
  // missing here hasn't been decided yet).
  poolSeason?: number;
  seasonPools?: Record<number, SeasonPool>;
  // Tournaments the league isn't playing, by season ('skipped' or 'before_start'); missing = played.
  seasonEvents?: SeasonEvents;
  // Entry fee status per tournament (for the event on show), by member id. Members get only theirs.
  entryPayments?: Partial<Record<TournamentId, Record<string, PaymentStatus>>>;
  // How each member says they paid, when they said (same scope as entryPayments).
  entryPaymentMethods?: Partial<Record<TournamentId, Record<string, string>>>;
};

export type SeasonPool = { enabled: boolean; fee: number | null; plan: PayoutPlan | null };

// 'reported': the member says they paid; 'confirmed': the commissioner checked it.
export type PaymentStatus = 'reported' | 'confirmed';

// passShare: what comes out of this pot first to pay the commissioner back for the season pass.
export type PayoutInfo = { season: number; entries: number; pot: number; manual: boolean; entrants?: string[]; passShare?: number };

export type PassPayback = { season: number; paid: number; shares: Partial<Record<TournamentId, number>> };

export type LeagueContact = { id: string; name: string; email: string; venmo?: string | null };

// Who members pay their entry fee to on Venmo.
export type LeagueVenmo = { userId: string; name: string; handle: string };

// A winner the commissioner has paid through Venmo this season.
export type PayoutSent = { place: number; userId: string | null; amount: number; sentAt: string };

// The pool as the signed-in user sees it: no winner scores, plus their role in it, its plan,
// and who runs it (shown to members as the league's contact).
export type SessionPool = Omit<PublicPool, 'winnerScores'> & {
  role: LeagueRole;
  plan: string;
  memberLimit: number | null;
  // Season the league is paid through (null for founder leagues) and whether that has lapsed.
  paidSeason: number | null;
  seasonExpired: boolean;
  memberCount: number;
  commissioners: LeagueContact[];
  // Whether this league uses Venmo (entry fees through Venmo, Pay Winners on Venmo, Venmo prompts).
  venmoEnabled?: boolean;
  // The App Review demo league: results only, no pre-tournament cards.
  isDemo?: boolean;
  // Its stand-in salaries for sample events that had no salary list ({ tournamentId: { golferId: salary } }).
  demoSalaries?: Record<string, Record<string, number>> | null;
  // The commissioner's Venmo, which entry fees go to (null until they add it, or when Venmo is off).
  venmo?: LeagueVenmo | null;
  // Commissioners only: winners already paid this season, per tournament.
  payoutsSent?: Partial<Record<TournamentId, PayoutSent[]>>;
  // The latest announcement from the commissioner this member hasn't seen yet (last 7 days).
  announcement?: PoolAnnouncement | null;
};

// adminView: the app admin has this league open without being a member of it.
export type LeagueSummary = { id: string; name: string; role: LeagueRole; adminView?: boolean };

export type SessionContext = {
  user: PublicUser | null;
  pool: SessionPool | null;
  entries: PublicPoolEntry[];
  // Every league the user belongs to (for the league switcher).
  leagues: LeagueSummary[];
  isAppAdmin: boolean;
  canCreateLeague: boolean;
};

export const EMPTY_SESSION: SessionContext = {
  user: null,
  pool: null,
  entries: [],
  leagues: [],
  isAppAdmin: false,
  canCreateLeague: false,
};

// Until payments ship, only the app admin can create leagues; LEAGUE_CREATION_OPEN=true opens it up.
export function canCreateLeagues(user: { email: string; displayName: string } | null | undefined) {
  return isAppAdmin(user) || process.env.LEAGUE_CREATION_OPEN === 'true';
}

export type MemberUpdates = {
  displayName?: string;
  email?: string;
  password?: string;
  // The member's Venmo username (null or '' clears it). Set by the commissioner or the app admin.
  venmo?: string | null;
  rosters?: Partial<Record<TournamentId, unknown>>;
  tieBreaks?: Partial<Record<TournamentId, number | null>>;
};

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const MAX_PLAYER_ID = Math.max(...PLAYER_POOL_WITH_PGA_IDS.map((player) => player.id));

// The app admin runs the app-wide tools (golfer salaries, fields, lock times, ...) for every
// league — the pool's operator, above every league's own commissioner. Who that is comes from
// APP_ADMIN_EMAILS (comma-separated) on the server, defaulting to the founder's account.
//
// Sign-ups don't verify the address, so an email must already belong to your own account
// BEFORE it goes in APP_ADMIN_EMAILS — otherwise whoever registers it first becomes admin.
// (Emails are unique, so an address that already has an account can't be claimed.)
const DEFAULT_APP_ADMIN_EMAILS = ['ctuck12@gmail.com'];

export function appAdminEmails(): string[] {
  const fromEnv = (process.env.APP_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => normalizeEmail(e))
    .filter(Boolean);
  return fromEnv.length ? fromEnv : DEFAULT_APP_ADMIN_EMAILS;
}

export function isAppAdmin(user: { email: string; displayName?: string } | null | undefined) {
  return Boolean(user && appAdminEmails().includes(normalizeEmail(user.email ?? '')));
}

// The Open 2026 rosters submitted before rosterSubmittedAt existed, in their actual
// submission order (synthetic times on the Monday picks opened; any post-feature
// submission is newer and sorts above them).
const LEGACY_ROSTER_SUBMITTED_AT: Record<string, Partial<Record<TournamentId, string>>> = {
  'Stephen Warren': { open: '2026-07-13T15:00:00.000Z' },
  'Brian Carr':     { open: '2026-07-13T16:00:00.000Z' },
  'Clayton Tucker': { open: '2026-07-13T17:00:00.000Z' },
};

export function nowIso() {
  return new Date().toISOString();
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function normalizeJoinCode(joinCode: string) {
  return joinCode.trim().toUpperCase();
}

export function hashPassword(password: string, salt: string) {
  return scryptSync(password, salt, 64).toString('hex');
}

export function sanitizeRoster(roster: unknown) {
  if (!Array.isArray(roster)) {
    return [];
  }

  const seen = new Set<number>();
  const sanitized: number[] = [];

  for (const value of roster) {
    const numeric = Number(value);

    if (!Number.isInteger(numeric) || numeric < 1 || numeric > MAX_PLAYER_ID || seen.has(numeric)) {
      continue;
    }

    seen.add(numeric);
    sanitized.push(numeric);

    if (sanitized.length === 6) {
      break;
    }
  }

  return sanitized;
}

// Stamp for every complete roster: recorded submission time, else the known legacy order,
// else the member's account-creation time (see LEGACY_ROSTER_SUBMITTED_AT).
export function resolveRosterSubmittedAt(user: {
  displayName: string;
  createdAt: string;
  rosters?: Partial<Record<TournamentId, number[]>>;
  rosterSubmittedAt?: Partial<Record<TournamentId, string>>;
}): Partial<Record<TournamentId, string>> {
  return Object.fromEntries(
    TOURNAMENT_IDS
      .filter((tid) => (user.rosters?.[tid] ?? []).length === 6)
      .map((tid) => [
        tid,
        user.rosterSubmittedAt?.[tid]
          ?? LEGACY_ROSTER_SUBMITTED_AT[user.displayName]?.[tid]
          ?? user.createdAt,
      ]),
  );
}

// Pick privacy: another member's picks for a tournament stay hidden while its pick window is
// open but not yet locked (the pre-start submission window). The commissioner sees everything,
// and every member always sees their OWN picks. Masking preserves the roster LENGTH (so "who has
// submitted" counts still work) but replaces the golfer ids with 0 so the actual picks are gone.
export function maskRostersFor(
  pool: { picksOpen: Partial<Record<TournamentId, boolean>>; lineupLocks: Partial<Record<TournamentId, boolean>> } | null,
  viewerIsCommissioner: boolean,
) {
  const tournamentRevealed = (tid: TournamentId): boolean =>
    !(pool?.picksOpen?.[tid] === true && pool?.lineupLocks?.[tid] !== true);

  return (
    rosters: Partial<Record<TournamentId, number[]>> | undefined,
    isSelf: boolean,
  ): Partial<Record<TournamentId, number[]>> => {
    if (viewerIsCommissioner || isSelf || !rosters) return rosters ?? {};
    const out: Partial<Record<TournamentId, number[]>> = {};
    for (const key of Object.keys(rosters) as TournamentId[]) {
      const ids = rosters[key] ?? [];
      out[key] = tournamentRevealed(key) ? ids : ids.map(() => 0);
    }
    return out;
  };
}
