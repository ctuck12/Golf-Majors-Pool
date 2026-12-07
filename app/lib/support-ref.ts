import { randomInt } from 'node:crypto';
import { db, ensureSchema } from './db';
import { picksSeason } from './tournament-config';
import { currentSeason } from './league-passes';
import { LOGIN_MAX_PER_EMAIL, loginFailEmailKey } from './login-limits';
import redis from './redis';

// Support reference codes. Every account gets one short code ("GMP-7KQ2X9") that goes at the
// bottom of its "Contact us" emails. The support agent looks the code up (see
// app/api/admin/support/route.ts) to get the account, its leagues, picks and fees, and what the
// person was using when they wrote in, so nothing has to be typed into the email itself.

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to read back
const KEEP_CONTACTS = 10;
const TOURNAMENTS = ['players', 'masters', 'pga', 'us-open', 'open'] as const;

function newCode() {
  let code = 'GMP-';
  for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export function normalizeRef(input: string) {
  const raw = input.trim().toUpperCase().replace(/\s+/g, '');
  const body = raw.startsWith('GMP-') ? raw.slice(4) : raw.startsWith('GMP') ? raw.slice(3) : raw;
  return /^[A-Z0-9]{6}$/.test(body) ? `GMP-${body}` : null;
}

// The account's code, made the first time it's asked for.
export async function supportRefFor(userId: string) {
  await ensureSchema();
  const sql = db();
  const [existing] = await sql<{ code: string }[]>`select code from support_refs where user_id = ${userId}`;
  if (existing) return existing.code;
  for (let attempt = 0; attempt < 5; attempt++) {
    const [row] = await sql<{ code: string }[]>`
      insert into support_refs (code, user_id) values (${newCode()}, ${userId})
      on conflict do nothing
      returning code
    `;
    if (row) return row.code;
    // Either the code was taken or another request just made this user's code.
    const [again] = await sql<{ code: string }[]>`select code from support_refs where user_id = ${userId}`;
    if (again) return again.code;
  }
  throw new Error('Could not make a support reference.');
}

export type ContactDetails = { app?: string; device?: string; screen?: string; build?: string };

const clip = (value: unknown, max = 120) => (typeof value === 'string' ? value.slice(0, max) : undefined);

// Records one tap on "Contact us" (what they were on), keeping only the latest few.
export async function recordSupportContact(userId: string, leagueId: string | null, details: ContactDetails) {
  const code = await supportRefFor(userId);
  const sql = db();
  const clean = { app: clip(details.app), device: clip(details.device), screen: clip(details.screen, 40), build: clip(details.build, 20) };
  await sql`insert into support_contacts (code, league_id, details) values (${code}, ${leagueId}, ${sql.json(clean)})`;
  await sql`
    delete from support_contacts where code = ${code} and id not in (
      select id from support_contacts where code = ${code} order by created_at desc limit ${KEEP_CONTACTS}
    )
  `;
  return code;
}

// The account a support code (preferred) or sign-in email points to, or null.
export async function findSupportUser(by: { ref?: string | null; email?: string | null }) {
  await ensureSchema();
  const sql = db();
  const ref = by.ref ? normalizeRef(by.ref) : null;
  const email = by.email?.trim().toLowerCase() || null;
  if (!ref && !email) return null;
  const [user] = ref
    ? await sql<UserLookupRow[]>`
        select u.id, u.email, u.display_name, u.phone, u.venmo, u.created_at, u.email_verified_at, u.active_league_id
        from support_refs r join users u on u.id = r.user_id where r.code = ${ref}`
    : await sql<UserLookupRow[]>`
        select id, email, display_name, phone, venmo, created_at, email_verified_at, active_league_id
        from users where email = ${email}`;
  return user ?? null;
}

// Sign-in state kept in Redis: is sign-in paused, and are a reset or confirmation code still live.
async function signInStatus(user: UserLookupRow) {
  try {
    const [fails, resetTtl, verifyTtl] = await Promise.all([
      redis.get(loginFailEmailKey(user.email)),
      redis.ttl(`password-reset-code:${user.email}`),
      redis.ttl(`email-verify:${user.id}`),
    ]);
    const failed = Number(fails ?? 0);
    return {
      failedAttemptsLast15Min: failed,
      paused: failed >= LOGIN_MAX_PER_EMAIL,
      resetCodeValidForMinutes: resetTtl > 0 ? Math.ceil(resetTtl / 60) : null,
      confirmationCodeValidForMinutes: verifyTtl > 0 ? Math.ceil(verifyTtl / 60) : null,
    };
  } catch {
    return null;
  }
}

// Everything support needs about one account, found by its code or its sign-in email.
export async function lookupSupport(by: { ref?: string | null; email?: string | null }) {
  const user = await findSupportUser(by);
  if (!user) return null;
  const sql = db();

  const [refRow] = await sql<{ code: string }[]>`select code from support_refs where user_id = ${user.id}`;
  const season = currentSeason();

  const leagues = await sql<{
    id: string; name: string; join_code: string; role: string; plan: string; member_limit: number | null;
    paid_season: number | null; venmo_enabled: boolean; members: number; joined_at: Date;
  }[]>`
    select l.id, l.name, l.join_code, m.role, l.plan, l.member_limit, l.paid_season, l.venmo_enabled, m.joined_at,
      (select count(*)::int from league_members x where x.league_id = l.id) as members
    from league_members m join leagues l on l.id = m.league_id
    where m.user_id = ${user.id}
    order by m.joined_at asc
  `;

  const rosters = await sql<{ league_id: string; tournament_id: string; season: number; golfer_ids: number[] | null; tie_break: number | null; submitted_at: Date | null; updated_at: Date }[]>`
    select league_id, tournament_id, season, golfer_ids, tie_break, submitted_at, updated_at
    from rosters where user_id = ${user.id}
  `;
  const payments = await sql<{ league_id: string; tournament_id: string; season: number; status: string; method: string | null }[]>`
    select league_id, tournament_id, season, status, method from league_entry_payments where user_id = ${user.id}
  `;

  // Tournaments each league isn't playing ('skipped' by the commissioner, or 'before_start').
  const seasonEvents = leagues.length
    ? await sql<{ league_id: string; tournament_id: string; season: number; status: string }[]>`
        select league_id, tournament_id, season, status from league_season_events where league_id in ${sql(leagues.map((l) => l.id))}
      `
    : [];

  const contacts = refRow
    ? await sql<{ league_id: string | null; details: ContactDetails; created_at: Date }[]>`
        select league_id, details, created_at from support_contacts where code = ${refRow.code} order by created_at desc limit 5
      `
    : [];
  const leagueName = new Map(leagues.map((l) => [l.id, l.name]));
  const [devices] = await sql<{ n: number }[]>`select count(*)::int as n from push_tokens where user_id = ${user.id}`;
  const actions = await sql<{ action: string; outcome: string; thread: string | null; created_at: Date }[]>`
    select action, outcome, thread, created_at from support_actions where user_id = ${user.id}
    order by created_at desc limit 10
  `;

  return {
    ref: refRow?.code ?? null,
    account: {
      id: user.id,
      name: user.display_name,
      email: user.email,
      phone: user.phone ?? null,
      venmo: user.venmo ?? null,
      createdAt: user.created_at.toISOString(),
      emailVerified: user.email_verified_at !== null,
      // iPhones signed in to this account with notifications allowed (0 = no app notifications).
      notificationDevices: devices?.n ?? 0,
    },
    // Sign-in pause and live reset / confirmation codes (null if Redis couldn't be read).
    signIn: await signInStatus(user),
    // What support already did for this account through the actions endpoints, newest first.
    supportActions: actions.map((a) => ({ at: a.created_at.toISOString(), action: a.action, outcome: a.outcome, thread: a.thread })),
    leagues: leagues.map((l) => ({
      name: l.name,
      joinCode: l.join_code,
      role: l.role,
      viewingNow: l.id === user.active_league_id,
      members: l.members,
      plan: l.plan === 'founder' ? 'Free for life' : `${l.member_limit ? `Up to ${l.member_limit}` : 'No limit'}, paid for ${l.paid_season ?? 'no'} season`,
      seasonExpired: l.plan !== 'founder' && (l.paid_season ?? 0) < season,
      collectsWithVenmo: l.venmo_enabled,
      joinedAt: l.joined_at.toISOString(),
      // This season's picks and entry fee for each tournament.
      tournaments: TOURNAMENTS.map((tid) => {
        const s = picksSeason(tid);
        const roster = rosters.find((r) => r.league_id === l.id && r.tournament_id === tid && r.season === s);
        const paid = payments.find((p) => p.league_id === l.id && p.tournament_id === tid && p.season === s);
        const excluded = seasonEvents.find((e) => e.league_id === l.id && e.tournament_id === tid && e.season === s);
        return {
          tournament: tid,
          season: s,
          // 'played', 'skipped' (commissioner chose not to play it) or 'before_start' (league created after it locked).
          leagueStatus: excluded?.status ?? 'played',
          picks: roster?.golfer_ids?.length ? `${roster.golfer_ids.length} golfers, submitted ${roster.submitted_at?.toISOString() ?? 'unknown'}, last changed ${roster.updated_at.toISOString()}` : 'none',
          tieBreak: roster?.tie_break ?? null,
          entryFee: paid ? `${paid.status}${paid.method ? ` (${paid.method})` : ''}` : 'not marked',
        };
      }),
    })),
    // What they were using when they tapped Contact us, newest first.
    recentContacts: contacts.map((c) => ({
      at: c.created_at.toISOString(),
      league: c.league_id ? leagueName.get(c.league_id) ?? '(a league they have since left)' : null,
      ...c.details,
    })),
  };
}

export type UserLookupRow = {
  id: string;
  email: string;
  display_name: string;
  phone: string | null;
  venmo: string | null;
  created_at: Date;
  email_verified_at: Date | null;
  active_league_id: string | null;
};
