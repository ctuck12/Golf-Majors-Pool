import { db } from './db';
import { currentSeason } from './league-passes';
import { appAdminEmails } from './pool-store-shared';
import { isEmailConfigured, sendSetupReminderEmail, type SetupChecklistItem, type SetupReminderEmailInput } from './email';
import { sendPushToUsers } from './push';
import { DAY, EVENT_NAMES, excludedEventsByLeague, lockText, seasonEvents, type SeasonEvent } from './renewal-reminders';

// "Set up your pool" reminders: for leagues that are active for the season (renewed, or founder
// leagues, which never expire) whose commissioner hasn't finished the "Get ready" checklist at
// the top of the Admin tab (app/admin-setup-card.tsx). Setup is done when, like that card says:
//   1. the season-long pool question is answered for this season (a league_season_pools row,
//      yes or no),
//   2. if the league charges entry fees, members know how to pay (the commissioner's Venmo when
//      the league uses Venmo, or a payment note), and
//   3. if the league charges entry fees, a payout plan is saved.
// A league with no entry fees is a free league: steps 2 and 3 count as done.
// (Entry fees and the payout plan carry over from season to season, so a returning league usually
// only has the season-pool question left.)
//
// When (times are the scheduled first tee time, when picks lock):
//   setup-4wk   4 weeks to 10 days before The Players
//   setup-10d   the last 10 days before The Players
//   setup-week  the week before the next major, for a league still not set up after The Players
//               locked (once a season, whichever major that is)
// Each goes out at most once per league per season (league_reminders_sent), push to the
// commissioner's phone plus an email. To keep it low-key:
//   - a league that needs renewing gets the renewal reminder instead (it isn't active yet), and a
//     commissioner never gets more than one of these reminders a day, across all their leagues
//     (renewal first);
//   - no reminder within 4 days of another renewal or setup reminder for the same league, or
//     within 3 days of the league being created or renewed (each window is several days long, so
//     a held-back reminder still goes out later in it);
//   - the app admin's own leagues are left out (the admin doesn't get the Get ready card);
//   - a dormant league (made before this season, nobody else in it, no picks last season) gets
//     one email a season and no push.
// Tournaments a league isn't playing this season (skipped, or before the league started; see
// league_season_events) are left out for that league: "the next major" is the next one it plays,
// its first played tournament stands in for The Players, the email's key dates list only the
// tournaments it plays, and a skipped tournament's entry fee doesn't make it a paid league.

export type SetupKind = 'setup-4wk' | 'setup-10d' | 'setup-week';
export const SETUP_KEY = 'season-setup';

export type SetupDue = { kind: SetupKind; next: SeasonEvent };

export function dueSetupReminder(season: number, now: number, excluded?: ReadonlySet<string>): SetupDue | null {
  const events = seasonEvents(season, excluded);
  const next = events.find((e) => e.lockAt > now);
  if (!next) return null;
  const untilLock = next.lockAt - now;
  if (next.id === events[0].id) { // the league's first tournament of the season (usually The Players)
    if (untilLock <= 10 * DAY) return { kind: 'setup-10d', next };
    if (untilLock <= 28 * DAY) return { kind: 'setup-4wk', next };
    return null;
  }
  return untilLock <= 7 * DAY ? { kind: 'setup-week', next } : null;
}

export type SetupState = {
  seasonPool: { decided: boolean; enabled: boolean; fee: number | null };
  fees: { min: number | null; max: number | null };
  payment: { venmoEnabled: boolean; venmo: boolean; note: boolean };
  payoutPlaces: number | null;
};

export type SetupStepKey = 'season-pool' | 'fees' | 'payment' | 'payouts';

const money = (n: number) => (Number.isInteger(n) ? `$${n.toLocaleString('en-US')}` : `$${n.toFixed(2)}`);

// What's left, in the order the Admin tab lists it.
export function missingSetupSteps(s: SetupState): SetupStepKey[] {
  const missing: SetupStepKey[] = [];
  if (!s.seasonPool.decided) missing.push('season-pool');
  if (s.fees.min === null) return missing; // free league: nothing to collect or pay out
  if (!(s.payment.venmoEnabled ? s.payment.venmo || s.payment.note : s.payment.note)) missing.push('payment');
  if (s.payoutPlaces === null) missing.push('payouts');
  return missing;
}

const PHRASES: Record<SetupStepKey, (s: SetupState) => string> = {
  'season-pool': () => 'decide whether to run a season-long pool',
  fees: () => 'set your entry fees',
  payment: (s) => (s.payment.venmoEnabled ? 'add your Venmo (or how members pay you)' : 'say how members pay you'),
  payouts: () => 'choose your payout plan',
};

function joinWords(parts: string[]) {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// "Set your entry fees and choose your payout plan for the 2027 season."
export function missingSummary(s: SetupState, season: number) {
  const text = joinWords(missingSetupSteps(s).map((key) => PHRASES[key](s)));
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} for the ${season} season.`;
}

// The email's checklist: the Admin tab's three steps, with what's set so far.
export function setupChecklist(s: SetupState, season: number): SetupChecklistItem[] {
  const free = s.fees.min === null;
  const feesDone = free || (s.payment.venmoEnabled ? s.payment.venmo || s.payment.note : s.payment.note);
  const feeRange = s.fees.min === null ? '' : s.fees.min === s.fees.max ? money(s.fees.min) : `${money(s.fees.min)}–${money(s.fees.max!)}`;
  return [
    {
      title: `${season} season-long pool`,
      done: s.seasonPool.decided,
      detail: !s.seasonPool.decided
        ? 'Yes or no: a separate buy-in and prize for the best total across the majors. Most leagues skip it.'
        : s.seasonPool.enabled
          ? `Yes${s.seasonPool.fee ? `, ${money(s.seasonPool.fee)} buy-in` : ''}.`
          : 'No, tournaments only.',
    },
    {
      title: 'Entry fees & how members pay',
      done: Boolean(feesDone),
      detail: free
        ? 'No entry fees: a free league.'
        : feesDone
        ? `${feeRange} per tournament · ${s.payment.venmoEnabled && s.payment.venmo ? 'paid on Venmo' : 'your payment note'}.`
        : `${feeRange} per tournament. ${s.payment.venmoEnabled ? 'Add your Venmo, or say how members pay you.' : 'Say how members pay you.'}`,
    },
    {
      title: 'Payouts',
      done: free || s.payoutPlaces !== null,
      detail: free
        ? 'Nothing to pay out without entry fees.'
        : s.payoutPlaces !== null
        ? `${s.payoutPlaces === 1 ? 'Winner takes the pot' : `Top ${s.payoutPlaces} paid`}. Amounts work themselves out as picks come in.`
        : 'Choose how many places get paid and how much.',
    },
  ];
}

// "Thu, Mar 11" (Central time, like the lock times in the app).
function shortDate(at: number) {
  return new Date(at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
}

// "Thu, Mar 11, 6:40 AM CST": short enough for one line on a phone, in the email's key dates.
export function keyDateText(at: number) {
  return new Date(at).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
  });
}

export function setupPushText(leagueName: string, season: number, due: SetupDue, s: SetupState) {
  const title = due.kind === 'setup-4wk' ? `Get ${leagueName} ready for ${season}` : `Finish setting up ${leagueName}`;
  const body = `${missingSummary(s, season)} ${EVENT_NAMES[due.next.id]} picks lock ${shortDate(due.next.lockAt)}.`;
  return { title, body };
}

// SQL condition: the league plays tournament t.tournament_id this season.
function playedSql(sql: ReturnType<typeof db>, season: number) {
  return sql`not exists (
    select 1 from league_season_events e where e.league_id = t.league_id and e.season = ${season} and e.tournament_id = t.tournament_id
  )`;
}

type Row = {
  id: string; name: string; join_code: string; created_at: Date;
  user_id: string; email: string; display_name: string;
  venmo_enabled: boolean; has_venmo: boolean; has_note: boolean; payout_places: number | null;
  pool_decided: boolean; pool_enabled: boolean | null; pool_fee: number | null;
  min_fee: number | null; max_fee: number | null; member_count: number; played_last_season: boolean;
  setup_sent: string[]; league_recent: boolean; user_recent: boolean; recently_renewed: boolean;
};

export type SetupPlanEntry = {
  leagueId: string; leagueName: string; joinCode: string; userId: string; email: string; displayName: string;
  memberCount: number; dormant: boolean; channels: ('push' | 'email')[];
  state: SetupState; missing: SetupStepKey[]; push: { title: string; body: string };
  due: SetupDue; keyDates: { name: string; lockText: string }[];
};
export type SetupSkip = { leagueId: string; leagueName: string; reason: string };

// Which active leagues would get which setup reminder now. excludeUserIds: commissioners already
// messaged today (the renewal reminder wins).
export async function planSetupReminders(now = new Date(), excludeUserIds: Iterable<string> = []) {
  const season = currentSeason(now);
  // `due`: the reminder for a league playing every tournament; each league's own is on its entry.
  const due = dueSetupReminder(season, now.getTime());
  const players = seasonEvents(season).find((e) => e.id === 'players') ?? null;
  const base = { season, due, playersLockAt: players ? new Date(players.lockAt).toISOString() : null };
  const t = now.getTime();
  if (!seasonEvents(season).some((e) => e.lockAt > t)) return { ...base, leagues: [] as SetupPlanEntry[], skipped: [] as SetupSkip[] };

  const sql = db();
  const excluded = await excludedEventsByLeague(season);
  const seasonStart = new Date(Date.UTC(season - 1, 8, 1)); // September 1
  const rows = await sql<Row[]>`
    select l.id, l.name, l.join_code, l.created_at,
      u.id as user_id, u.email, u.display_name,
      l.venmo_enabled, coalesce(u.venmo, '') <> '' as has_venmo, coalesce(trim(l.payment_note), '') <> '' as has_note,
      case when l.payout_plan is null then null else coalesce(jsonb_array_length(l.payout_plan -> 'places'), 0) end as payout_places,
      p.league_id is not null as pool_decided, p.enabled as pool_enabled, p.fee as pool_fee,
      (select min(t.entry_fee) from league_tournaments t where t.league_id = l.id and t.entry_fee > 0 and ${playedSql(sql, season)}) as min_fee,
      (select max(t.entry_fee) from league_tournaments t where t.league_id = l.id and t.entry_fee > 0 and ${playedSql(sql, season)}) as max_fee,
      (select count(*) from league_members mm where mm.league_id = l.id)::int as member_count,
      exists (
        select 1 from rosters r where r.league_id = l.id and r.season = ${season - 1}
          and r.golfer_ids is not null and cardinality(r.golfer_ids) > 0
      ) as played_last_season,
      array(
        select s.kind from league_reminders_sent s
        where s.league_id = l.id and s.tournament_id = ${SETUP_KEY} and s.season = ${season}
      ) as setup_sent,
      exists (
        select 1 from league_reminders_sent s
        where s.league_id = l.id and (s.kind like 'renew-%' or s.kind like 'setup-%')
          and s.sent_at > ${new Date(t - 4 * DAY)}
      ) as league_recent,
      exists (
        select 1 from league_reminders_sent s
        join league_members cm on cm.league_id = s.league_id and cm.role = 'commissioner'
        where cm.user_id = u.id and (s.kind like 'renew-%' or s.kind like 'setup-%')
          and s.sent_at > ${new Date(t - 20 * 60 * 60 * 1000)}
      ) as user_recent,
      exists (
        select 1 from league_purchases lp
        where lp.league_id = l.id and lp.action = 'renew' and lp.redeemed_at > ${new Date(t - 3 * DAY)}
      ) as recently_renewed
    from leagues l
    join league_members m on m.league_id = l.id and m.role = 'commissioner'
    join users u on u.id = m.user_id
    left join league_season_pools p on p.league_id = l.id and p.season = ${season}
    where coalesce(l.is_demo, false) = false
      and lower(u.email) <> all(${appAdminEmails()})
      and (l.plan = 'founder' or coalesce(l.paid_season, 0) >= ${season})
    order by l.created_at, l.id
  `;

  const busyUsers = new Set(excludeUserIds);
  const leagues: SetupPlanEntry[] = [];
  const skipped: SetupSkip[] = [];
  for (const r of rows) {
    const leagueExcluded = excluded.get(r.id);
    const due = dueSetupReminder(season, t, leagueExcluded);
    if (!due) continue;
    const state: SetupState = {
      seasonPool: { decided: r.pool_decided, enabled: r.pool_enabled === true, fee: r.pool_fee },
      fees: { min: r.min_fee, max: r.max_fee },
      payment: { venmoEnabled: r.venmo_enabled !== false, venmo: r.has_venmo, note: r.has_note },
      payoutPlaces: r.payout_places,
    };
    const missing = missingSetupSteps(state);
    if (missing.length === 0) continue; // all set
    const dormant = new Date(r.created_at) < seasonStart && r.member_count <= 1 && !r.played_last_season;
    const skip = (reason: string) => skipped.push({ leagueId: r.id, leagueName: r.name, reason });
    if (r.setup_sent.includes(due.kind)) { skip(`${due.kind} already sent`); continue; }
    if (dormant && r.setup_sent.length > 0) { skip('dormant league: one reminder a season'); continue; }
    const age = t - new Date(r.created_at).getTime();
    if (age >= 0 && age < 3 * DAY) { skip('league created in the last 3 days'); continue; }
    if (r.recently_renewed) { skip('renewed in the last 3 days'); continue; }
    if (r.league_recent) { skip('another reminder for this league in the last 4 days'); continue; }
    if (r.user_recent || busyUsers.has(r.user_id)) { skip('commissioner already got a reminder today'); continue; }
    busyUsers.add(r.user_id);
    leagues.push({
      leagueId: r.id, leagueName: r.name, joinCode: r.join_code, userId: r.user_id, email: r.email, displayName: r.display_name,
      memberCount: r.member_count, dormant, channels: dormant ? ['email'] : ['push', 'email'],
      state, missing, push: setupPushText(r.name, season, due, state),
      due, keyDates: keyDates(season, t, leagueExcluded),
    });
  }
  return { ...base, leagues, skipped };
}

// The league's tournaments still to come, for the email's key dates.
function keyDates(season: number, now: number, excluded?: ReadonlySet<string>) {
  return seasonEvents(season, excluded)
    .filter((e) => e.lockAt > now)
    .map((e) => ({ name: EVENT_NAMES[e.id], lockText: keyDateText(e.lockAt) }));
}

// The setup reminder email for one planned league.
export function setupReminderEmailInput(league: SetupPlanEntry, season: number): SetupReminderEmailInput {
  return {
    to: league.email,
    displayName: league.displayName,
    leagueName: league.leagueName,
    season,
    summary: missingSummary(league.state, season),
    checklist: setupChecklist(league.state, season),
    memberCount: league.memberCount,
    joinCode: league.joinCode,
    nextEventName: EVENT_NAMES[league.due.next.id],
    nextLockText: lockText(league.due.next.lockAt),
    keyDates: league.keyDates,
    urgent: league.due.kind !== 'setup-4wk',
  };
}

export async function sendSetupReminders(now = new Date(), excludeUserIds: Iterable<string> = []) {
  const plan = await planSetupReminders(now, excludeUserIds);
  const { season } = plan;
  const sql = db();
  let sent = 0;
  const kinds = new Set<string>();
  for (const league of plan.leagues) {
    const due = league.due;
    const claimed = await sql`
      insert into league_reminders_sent (league_id, tournament_id, season, kind)
      values (${league.leagueId}, ${SETUP_KEY}, ${season}, ${due.kind})
      on conflict do nothing
      returning 1
    `;
    if (claimed.length === 0) continue;
    if (league.channels.includes('push')) {
      await sendPushToUsers([league.userId], { ...league.push, data: { tab: 'Commissioner Hub' } }).catch(() => 0);
    }
    if (isEmailConfigured()) {
      await sendSetupReminderEmail(setupReminderEmailInput(league, season)).catch(() => {});
    }
    kinds.add(due.kind);
    sent++;
  }
  return { season, kind: [...kinds].join(',') || null, sent };
}
