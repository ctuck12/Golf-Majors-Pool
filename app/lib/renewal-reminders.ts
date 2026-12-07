import { db } from './db';
import { currentSeason } from './league-passes';
import { getTournamentMeta, TOURNAMENT_KEYS } from './tournament-config';
import { isEmailConfigured, sendRenewalReminderEmail } from './email';
import { sendPushToUsers } from './push';

// Reminders to commissioners whose league hasn't been renewed for the new season (a new season
// starts September 1; until a league is renewed, its members can't make picks or join). Nothing
// goes out in the fall: September is far too early to ask.
//   - about 3 weeks before The Players (or the first tournament the league plays)
//   - the week of each major still to come, so a league that missed The Players is reminded
//     before the Masters, and so on
// Each one goes out once per league (push to the commissioner's phone, plus an email). Only
// leagues that were paid last season are reminded; free leagues never expire.
// Leagues that are active for the season get "set up your pool" reminders instead
// (app/lib/setup-reminders.ts); the two never overlap.

export const EVENT_NAMES: Record<string, string> = {
  players: 'The Players',
  masters: 'The Masters',
  pga: 'The PGA Championship',
  'us-open': 'The U.S. Open',
  open: 'The Open',
};
export const DAY = 24 * 60 * 60 * 1000;

export type SeasonEvent = { id: string; lockAt: number };

// The season's tournaments with their scheduled pick-lock times, in order. `excluded`: tournaments
// a league isn't playing this season (skipped, or before the league started; see
// league_season_events), left out.
export function seasonEvents(season: number, excluded: ReadonlySet<string> = new Set()): SeasonEvent[] {
  return TOURNAMENT_KEYS.filter((id) => !excluded.has(id))
    .map((id) => ({ id, lockAt: Date.parse(getTournamentMeta(id, season)?.lockAtUtc ?? '') }))
    .filter((e) => !Number.isNaN(e.lockAt));
}

// Each league's excluded tournaments for a season: league id -> tournament ids.
export async function excludedEventsByLeague(season: number) {
  const rows = await db()<{ league_id: string; tournament_id: string }[]>`
    select league_id, tournament_id from league_season_events where season = ${season}
  `;
  const map = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!map.has(r.league_id)) map.set(r.league_id, new Set());
    map.get(r.league_id)!.add(r.tournament_id);
  }
  return map;
}
const NONE: ReadonlySet<string> = new Set();

type Reminder = { kind: string; tournamentId: string; urgent: boolean; next: SeasonEvent | null };

// Which reminder is due now for a league that needs renewing, if any. `excluded`: tournaments the
// league isn't playing this season (it's reminded before the next one it does play).
export function dueRenewalReminder(season: number, now: number, excluded: ReadonlySet<string> = NONE): Reminder | null {
  const next = seasonEvents(season, excluded).find((e) => e.lockAt > now) ?? null;
  if (!next) return null; // the season's majors are all under way or over
  const untilLock = next.lockAt - now;
  if (untilLock <= 7 * DAY) return { kind: 'renew-week', tournamentId: next.id, urgent: true, next };
  // The 3-week heads-up is for the season's first tournament (The Players, or the first one the
  // league plays); after that, only the week-of reminders.
  const first = seasonEvents(season, excluded)[0];
  if (next.id === first?.id && untilLock <= 21 * DAY) return { kind: 'renew-3wk', tournamentId: next.id, urgent: false, next };
  return null;
}

// "Thursday, March 11, 6:40 AM CST"
export function lockText(lockAt: number) {
  return new Date(lockAt).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
  });
}

export type RenewalCandidate = { leagueId: string; leagueName: string; userId: string; email: string; displayName: string; due: Reminder };

// The leagues that would get a renewal reminder now (not yet sent this one).
export async function planRenewalReminders(now = new Date()) {
  const season = currentSeason(now);
  // `due`: the reminder for a league playing every tournament; each league's own (which skips
  // the tournaments it isn't playing) is on its entry.
  const due = dueRenewalReminder(season, now.getTime());
  if (!due) return { season, due: null, leagues: [] as RenewalCandidate[] };
  const sql = db();
  const rows = await sql<{ id: string; name: string; user_id: string; email: string; display_name: string }[]>`
    select l.id, l.name, u.id as user_id, u.email, u.display_name
    from leagues l
    join league_members m on m.league_id = l.id and m.role = 'commissioner'
    join users u on u.id = m.user_id
    where l.plan <> 'founder' and l.paid_season = ${season - 1}
  `;
  const sentRows = await sql<{ league_id: string; tournament_id: string; kind: string }[]>`
    select league_id, tournament_id, kind from league_reminders_sent where season = ${season} and kind like 'renew-%'
  `;
  const sent = new Set(sentRows.map((r) => `${r.league_id}|${r.tournament_id}|${r.kind}`));
  const excluded = await excludedEventsByLeague(season);
  const leagues: RenewalCandidate[] = [];
  for (const r of rows) {
    const leagueDue = dueRenewalReminder(season, now.getTime(), excluded.get(r.id) ?? NONE);
    if (!leagueDue || sent.has(`${r.id}|${leagueDue.tournamentId}|${leagueDue.kind}`)) continue;
    leagues.push({ leagueId: r.id, leagueName: r.name, userId: r.user_id, email: r.email, displayName: r.display_name, due: leagueDue });
  }
  return { season, due, leagues };
}

export async function sendRenewalReminders(now = new Date()) {
  const { season, leagues } = await planRenewalReminders(now);
  const messaged: string[] = [];

  const sql = db();
  let sent = 0;
  const kinds = new Set<string>();
  for (const league of leagues) {
    const due = league.due;
    kinds.add(due.kind);
    // Once per league per reminder (the key includes the season).
    const claimed = await sql`
      insert into league_reminders_sent (league_id, tournament_id, season, kind)
      values (${league.leagueId}, ${due.tournamentId}, ${season}, ${due.kind})
      on conflict do nothing
      returning 1
    `;
    if (claimed.length === 0) continue;

    const nextName = due.next ? EVENT_NAMES[due.next.id] : null;
    const title = due.urgent && nextName ? `Renew ${league.leagueName} before ${nextName}` : `Renew ${league.leagueName} for ${season}`;
    const body = due.urgent && nextName
      ? `${nextName} picks lock ${lockText(due.next!.lockAt)}. Members can't make picks until you renew.`
      : `Your ${season} season pass is due. Members can't make picks or join until you renew.`;
    await sendPushToUsers([league.userId], { title, body, data: { tab: 'Commissioner Hub' } }).catch(() => 0);
    if (isEmailConfigured()) {
      await sendRenewalReminderEmail({
        to: league.email,
        displayName: league.displayName,
        leagueName: league.leagueName,
        season,
        nextEventName: nextName,
        nextLockText: due.next ? lockText(due.next.lockAt) : null,
        urgent: due.urgent,
      }).catch(() => {});
    }
    messaged.push(league.userId);
    sent++;
  }
  return { season, kind: [...kinds].join(',') || null, sent, userIds: messaged };
}
