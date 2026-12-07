import { canonicalNameKey } from './name-match';
import { getDynamicPlayers } from './dynamic-pool-store';
import { PLAYER_POOL_WITH_PGA_IDS } from './player-pool';
import { formatMoney, placeLabel } from './venmo';
import { readLeaderboardCache } from './scorecard-store';
import { currentTournamentMeta, effectiveLockTime } from './tournament-config';
import { getLockTimeOverrides } from './lock-time-store';
import { allCommissionerIds, allLeagueMemberIds, leagueCommissionerIds, leaguePickStatus, leaguesForPlacingAlerts, membersMissingPicks, membersWhoPicked, membersWithPicks, pushTokensByUser, type TournamentId } from './pool-store';
import { isPushConfigured, sendPushOnce, sendPushToTokens } from './push';
import { leaguePlacings, nextAlert, type AlertState } from './placing-alerts';
import redis from './redis';

// What the app sends as push notifications, and when. Each is sent at most once (per league,
// event, round or payment as fits), so the every-2-minutes score refresh can call these freely.

const NAMES: Record<TournamentId, string> = {
  players: 'The Players',
  masters: 'The Masters',
  pga: 'the PGA Championship',
  'us-open': 'the U.S. Open',
  open: 'The Open',
};
const TITLE: Record<TournamentId, string> = {
  players: 'The Players',
  masters: 'The Masters',
  pga: 'PGA Championship',
  'us-open': 'U.S. Open',
  open: 'The Open',
};
const DAY = 24 * 60 * 60;

// Picks opened (by the app admin, for every league at once, the Monday of tournament week): every
// member gets "picks are open"; commissioners get their own version instead, reminding them to send
// their pool the details, which opens Message Your Pool when tapped.
export async function pushPicksOpen(input: { tournamentId: TournamentId; season: number; adminId: string }) {
  if (!isPushConfigured()) return;
  // Only leagues playing this event (a league that skipped it, or started after it, hears nothing).
  const event = { tournamentId: input.tournamentId, season: input.season };
  const commissioners = new Set((await allCommissionerIds(event)).filter((id) => id !== input.adminId));
  const members = (await allLeagueMemberIds(event)).filter((id) => id !== input.adminId && !commissioners.has(id));
  await sendPushOnce(`picks-open:all:${input.tournamentId}:${input.season}`, 30 * DAY, members, {
    title: `${TITLE[input.tournamentId]} picks are open ⛳`,
    body: 'The field is set. Pick your 6 golfers before the first tee time.',
    data: { tab: 'My Entries', open: 'picks' },
  });
  await sendPushOnce(`picks-open:commissioners:${input.tournamentId}:${input.season}`, 30 * DAY, [...commissioners], {
    title: `${TITLE[input.tournamentId]} picks are open: tell your pool ⛳`,
    body: 'Your members got a heads-up. Tap to send them the details (lock time, entry fee, payouts, link) by text or app notification.',
    data: { tab: 'Commissioner Hub', open: 'message' },
  });
}

// A member submitted their picks: their league's commissioners hear about it (once per member and
// event, not on later edits), so they can check whether the entry fee came in. Tapping opens the
// Entry Fee Tracker when there's a fee.
export async function pushPicksSubmitted(input: { leagueId: string; userId: string; memberName: string; tournamentId: TournamentId; season: number; entryFee: number }) {
  if (!isPushConfigured()) return;
  const commissioners = (await leagueCommissionerIds(input.leagueId)).filter((id) => id !== input.userId);
  const fee = input.entryFee > 0;
  await sendPushOnce(`picks-submitted:${input.leagueId}:${input.userId}:${input.tournamentId}:${input.season}`, 60 * DAY, commissioners, {
    title: `${input.memberName} submitted their picks ✅`,
    body: fee
      ? `${TITLE[input.tournamentId]} roster is in. Tap to check if they've paid the ${formatMoney(input.entryFee)} entry fee.`
      : `${TITLE[input.tournamentId]} roster is in.`,
    data: fee ? { tab: 'Commissioner Hub', open: 'fees' } : { tab: 'Commissioner Hub' },
  });
}

// A commissioner paid a winner (through Venmo, or marked as paid another way).
export async function pushYouWerePaid(input: { userId: string; commissionerName: string; tournamentId: TournamentId; place: number; amount: number; season: number }) {
  if (!isPushConfigured()) return;
  await sendPushOnce(`paid:${input.userId}:${input.tournamentId}:${input.season}:${input.place}`, 60 * DAY, [input.userId], {
    title: "You've been paid 💸",
    body: `${input.commissionerName} sent your ${TITLE[input.tournamentId]} ${placeLabel(input.place)} place winnings: ${formatMoney(input.amount)}.`,
  });
}

// Evening reminders go out at a set hour in each person's own time zone (from their phone);
// anyone whose zone we don't know yet gets Central time.
export const DEFAULT_TIME_ZONE = 'America/Chicago';

function zoneParts(ms: number, zone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), min: Number(p.minute) };
}

// hour:00 local time in a zone on a given local date, as UTC ms.
function localTimeMs(zone: string, y: number, m: number, d: number, hour: number) {
  const guess = Date.UTC(y, m - 1, d, hour, 0);
  const wall = zoneParts(guess, zone);
  const offset = Date.UTC(wall.y, wall.m - 1, wall.d, wall.h, wall.min) - guess;
  return guess - offset;
}

// The last `hour`:00 (local, in `zone`) that's at least `marginMs` before picks lock: normally
// the evening before (7:30 AM ET lock → 7 PM the night before), but the same evening when the lock
// is overnight there (The Open, from the West Coast).
export function eveningBeforeLockMs(lockIso: string, zone: string, hour: number, marginMs: number) {
  const lockMs = Date.parse(lockIso);
  const lock = zoneParts(lockMs, zone);
  const sameDay = localTimeMs(zone, lock.y, lock.m, lock.d, hour);
  return sameDay <= lockMs - marginMs ? sameDay : localTimeMs(zone, lock.y, lock.m, lock.d - 1, hour);
}

// The old name: 7 PM Central the evening before.
export function nightBeforeLockMs(lockIso: string) {
  return eveningBeforeLockMs(lockIso, DEFAULT_TIME_ZONE, 19, 3 * 60 * 60 * 1000);
}

// "Thu 7:30 AM ET"-style lock time in someone's zone, and whether it's tomorrow or tonight for them.
function lockLabel(lockIso: string, zone: string, nowMs: number) {
  const ms = Date.parse(lockIso);
  const day = (t: number) => new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' }).format(new Date(t));
  const time = new Date(ms).toLocaleTimeString('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const when = day(ms) === day(nowMs) ? 'tonight' : 'tomorrow';
  return { when, time };
}

const HOUR = 60 * 60 * 1000;
// Sent once per zone; if the refresh was down right at the hour, up to 4 hours later still counts.
const SEND_WINDOW = 4 * HOUR;

// The evening before picks lock, in each person's own time zone:
//  - 7 PM: members (of leagues with picks open) who haven't saved any picks.
//  - 8 PM: each league's commissioners, with how many members still need picks; tapping it opens
//    Message Your Pool on the Last call text.
async function pushEveningReminders(tournamentId: TournamentId, season: number, lockIso: string) {
  const now = Date.now();
  if (Date.parse(lockIso) - now <= 2 * HOUR) return;
  const rows = await leaguePickStatus(tournamentId, season);
  if (!rows.length) return;
  const zoneOf = (tz: string | null) => (tz && validZone(tz) ? tz : DEFAULT_TIME_ZONE);

  // Members, grouped by time zone.
  const missingByZone = new Map<string, Set<string>>();
  for (const row of rows) {
    if (row.picked) continue;
    const zone = zoneOf(row.time_zone);
    if (!missingByZone.has(zone)) missingByZone.set(zone, new Set());
    missingByZone.get(zone)!.add(row.user_id);
  }
  for (const [zone, ids] of missingByZone) {
    const at = eveningBeforeLockMs(lockIso, zone, 19, 3 * HOUR);
    if (now < at || now >= at + SEND_WINDOW) continue;
    const { when, time } = lockLabel(lockIso, zone, now);
    await sendPushOnce(`lock-evening:${tournamentId}:${season}:${zone}`, 7 * DAY, [...ids], {
      title: `${TITLE[tournamentId]} picks lock ${when} ⛳`,
      body: `You haven't made your picks yet. They lock at ${time}, so get your roster in ${when === 'tonight' ? 'soon' : 'tonight'}!`,
      data: { tab: 'My Entries', open: 'picks' },
    }).catch(() => 0);
  }

  // Commissioners, one per league, at 8 PM their time.
  const leagues = new Map<string, { name: string; missing: number; commissioners: { id: string; zone: string }[] }>();
  for (const row of rows) {
    const league = leagues.get(row.league_id) ?? { name: row.league_name, missing: 0, commissioners: [] };
    if (row.role === 'commissioner') league.commissioners.push({ id: row.user_id, zone: zoneOf(row.time_zone) });
    else if (!row.picked) league.missing += 1;
    leagues.set(row.league_id, league);
  }
  for (const [leagueId, league] of leagues) {
    if (league.missing === 0) continue;
    for (const c of league.commissioners) {
      const at = eveningBeforeLockMs(lockIso, c.zone, 20, 2 * HOUR);
      if (now < at || now >= at + SEND_WINDOW) continue;
      const { when, time } = lockLabel(lockIso, c.zone, now);
      const who = league.missing === 1 ? '1 member still needs picks' : `${league.missing} members still need picks`;
      await sendPushOnce(`commish-last-call:${tournamentId}:${season}:${leagueId}:${c.id}`, 7 * DAY, [c.id], {
        title: `${TITLE[tournamentId]} last call ⏰`,
        body: `${who} in ${league.name}. They lock ${when} at ${time}. Tap to send a last call text.`,
        data: { tab: 'Commissioner Hub', open: 'last-call' },
      }).catch(() => 0);
    }
  }
}

function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// From the score refresh: the night-before reminder, the 2-hour warning, a new solo leader, and final results.
export async function pushFromScoreRefresh(tournamentId: TournamentId, refreshResult: string) {
  if (!isPushConfigured()) return;
  const meta = currentTournamentMeta(tournamentId);
  if (!meta) return;
  const season = Number(meta.year);

  // Picks lock in about 2 hours: to members of leagues with picks open who haven't picked.
  const overrides = await getLockTimeOverrides().catch((): Awaited<ReturnType<typeof getLockTimeOverrides>> => ({}));
  const lockIso = effectiveLockTime(overrides[tournamentId as keyof typeof overrides], meta.lockAtUtc);
  if (lockIso) {
    const untilLock = Date.parse(lockIso) - Date.now();
    // The evening before: 7 PM (members) and 8 PM (commissioners), each in their own time zone.
    await pushEveningReminders(tournamentId, season, lockIso).catch(() => {});
    if (untilLock > 0 && untilLock <= 2 * 60 * 60 * 1000) {
      const missing = await membersMissingPicks(tournamentId, season);
      await sendPushOnce(`lock-soon:${tournamentId}:${season}`, 7 * DAY, missing, {
        title: `${TITLE[tournamentId]} picks lock soon ⏰`,
        body: `Picks lock at the first tee time, about ${untilLock > 90 * 60 * 1000 ? '2 hours' : 'an hour'} from now. You haven't made yours yet.`,
        data: { tab: 'My Entries', open: 'picks' },
      });
    }
  }

  // Only a refresh of this season's live event counts (not last season's results kept on show).
  const live = refreshResult === 'tournament-complete-marked' || refreshResult === 'live-scorecards-refreshed' || refreshResult === 'leaderboard-refreshed' || /^round-\d+-complete/.test(refreshResult);
  if (!live) return;
  const cache = await readLeaderboardCache(tournamentId).catch(() => null);
  if (!cache || cache.notStarted) return;

  // Final results, the moment the event is marked complete.
  if (refreshResult === 'tournament-complete-marked') {
    const players = await membersWithPicks(tournamentId, season);
    await sendPushOnce(`final:${tournamentId}:${season}`, 30 * DAY, players, {
      title: `${TITLE[tournamentId]} is final 🏆`,
      body: `The results are in. See where you finished.`,
      data: { tab: 'Standings' },
    });
    return;
  }

  // A golfer takes the solo lead: to everyone who picked them, once per golfer per round.
  if (cache.tournamentComplete) return;

  // Moving into, or out of, your league's paying places.
  await pushPlacingChanges(tournamentId, season).catch(() => {});
  const leaders = cache.leaderboard.filter((row) => String(row.position).trim() === '1');
  if (leaders.length !== 1) return;
  const leader = leaders[0];
  const name = `${leader.firstName} ${leader.lastName}`.trim();
  const key = canonicalNameKey(name);
  const dynamic = await getDynamicPlayers().catch(() => []);
  const match = [...PLAYER_POOL_WITH_PGA_IDS, ...dynamic].find((p) => canonicalNameKey(p.name) === key);
  if (!match) return;
  const owners = await membersWhoPicked(tournamentId, season, match.id);
  const thru = leader.thru && leader.thru !== 'F' ? ` thru ${leader.thru}` : '';
  await sendPushOnce(`leader:${tournamentId}:${season}:${cache.currentRound}:${match.id}`, 7 * DAY, owners, {
    title: `${name} leads ${NAMES[tournamentId]}! 🔥`,
    body: `Your pick is alone in first at ${leader.total}${thru}.`,
    data: { tab: 'Standings' },
  });
}


// "You're in the money" / "You dropped out of the money": per league, against the places that
// league pays (its payout plan, or the amounts typed in for this event). Uses the same golfer
// points as the leaderboard. A change has to last 10 minutes, and each member gets at most one
// of these per league every 45 minutes, so live swings don't flood anyone.
async function pushPlacingChanges(tournamentId: TournamentId, season: number) {
  const { GET } = await import('../api/leaderboard/route');
  const res = await GET(new Request(`http://internal/api/leaderboard?tournamentId=${tournamentId}`));
  const feed = (await res.json()) as { season?: number; players?: { canonicalName?: string; scoreBreakdown?: { totalPoints?: number } }[] };
  if (feed.season !== season || !feed.players?.length) return;

  const dynamic = await getDynamicPlayers().catch(() => []);
  const idByName = new Map([...PLAYER_POOL_WITH_PGA_IDS, ...dynamic].map((p) => [canonicalNameKey(p.name), p.id]));
  const pointsByGolfer = new Map<number, number>();
  for (const row of feed.players) {
    const id = idByName.get(canonicalNameKey(row.canonicalName ?? ''));
    if (id != null) pointsByGolfer.set(id, row.scoreBreakdown?.totalPoints ?? 0);
  }

  const now = Date.now();
  for (const league of await leaguesForPlacingAlerts(tournamentId, season)) {
    // Nothing to win or lose when the league pays nobody, or pays everyone who entered.
    if (league.places < 1 || league.entries.length <= league.places) continue;
    const placings = leaguePlacings(league.entries, pointsByGolfer, league.places);
    const key = `push-placing:${league.id}:${tournamentId}:${season}`;
    const stored = await redis.hgetall(key).catch(() => ({} as Record<string, string>));
    const updates: Record<string, string> = {};
    const toSend: { userId: string; inMoney: boolean; rank: number; tied: boolean; points: number }[] = [];
    for (const p of placings) {
      let prev: AlertState | undefined;
      try {
        prev = stored[p.userId] ? (JSON.parse(stored[p.userId]) as AlertState) : undefined;
      } catch {
        prev = undefined;
      }
      const { send, state } = nextAlert(prev, p.inMoney, now);
      if (JSON.stringify(state) !== JSON.stringify(prev ?? null)) updates[p.userId] = JSON.stringify(state);
      if (send) toSend.push(p);
    }
    if (Object.keys(updates).length) {
      await redis.hset(key, updates).catch(() => {});
      await redis.expire(key, 14 * DAY).catch(() => {});
    }
    if (toSend.length === 0) continue;
    const pays = league.places === 1 ? 'winner takes all' : `top ${league.places} get paid`;
    const tokens = await pushTokensByUser(toSend.map((p) => p.userId));
    for (const p of toSend) {
      const userTokens = tokens.get(p.userId) ?? [];
      if (userTokens.length === 0) continue;
      const place = `${p.tied ? 'T' : ''}${placeLabel(p.rank)}`;
      await sendPushToTokens(userTokens, p.inMoney
        ? {
            title: "You're in the money! 💰",
            body: `You're ${place} in ${league.name} for ${TITLE[tournamentId]} with ${p.points} pts (${pays}).`,
            data: { tab: 'Standings' },
          }
        : {
            title: 'You dropped out of the money 📉',
            body: `You're ${place} in ${league.name} for ${TITLE[tournamentId]} now (${pays}). Still time to climb back.`,
            data: { tab: 'Standings' },
          });
    }
  }
}
