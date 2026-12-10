// API smoke tests: run against a fresh app (`next start`) backed by an empty Postgres + Redis.
// Used by .github/workflows/ci.yml; locally: BASE_URL=http://localhost:3000 node tests/api-smoke.mjs
//
// Covers the flows that would hurt most if they broke: sign-up and sign-in, leagues and join codes,
// one commissioner per league, Venmo and entry fees, saving picks, leaving a league, Past Results
// per league, which tournaments a league plays (late start, skip / un-skip), admin-only tools, the
// sign-in attempt limit, and the support agent's actions with their confirm links. (Email isn't
// configured in CI, so new accounts are confirmed straight away.)
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
// The same database the server under test uses. Support confirm links only go out by email (not
// set up in CI), so those checks read and adjust the link in the database; skipped without it.
const DATABASE_URL = process.env.DATABASE_URL ?? '';
// A stand-in for RevenueCat on this port; the server must have REVENUECAT_API_BASE pointing at it
// and any REVENUECAT_SECRET_KEY. The season pass checks are skipped without it.
const REVENUECAT_MOCK_PORT = Number(process.env.REVENUECAT_MOCK_PORT ?? 0);
const CRON_SECRET = process.env.CRON_SECRET ?? '';
// The support agent's key; the server under test must have the same SUPPORT_LOOKUP_TOKEN.
const SUPPORT_TOKEN = process.env.SUPPORT_LOOKUP_TOKEN ?? '';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'ctuck12@gmail.com';
const jar = {};
let passed = 0;

async function call(who, path, method = 'GET', body, headers = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookie = res.headers.get('set-cookie');
  if (cookie) jar[who] = cookie.split(';')[0];
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok  ${name}`);
}

// RevenueCat stand-in: what each user id has bought (non-subscription purchases by product id).
const revenueCat = new Map();
const revenueCatServer = REVENUECAT_MOCK_PORT
  ? http.createServer((req, res) => {
      const userId = decodeURIComponent(req.url.match(/^\/v1\/subscribers\/([^/?]+)/)?.[1] ?? '');
      const purchases = revenueCat.get(userId);
      res.writeHead(purchases ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(purchases ? { subscriber: { non_subscriptions: purchases } } : {}));
    }).listen(REVENUECAT_MOCK_PORT, '127.0.0.1')
  : null;

const unique = Date.now().toString(36);
const email = (who) => `${who}-${unique}@example.com`;

await check('admin signs up and creates a free league', async () => {
  let r = await call('admin', '/api/auth/register', 'POST', { firstName: 'App', lastName: 'Admin', email: ADMIN_EMAIL, phone: '5550000001', password: 'password123' });
  if (r.status !== 200) r = await call('admin', '/api/auth/login', 'POST', { email: ADMIN_EMAIL, phone: '5550000001', password: 'password123' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('admin', '/api/leagues', 'POST', { name: `Smoke League ${unique}` });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.pool.role, 'commissioner');
  jar.code = r.json.pool.joinCode;
  jar.leagueId = r.json.pool.id;
  // A tournament this new league plays: one whose picks haven't locked yet (a league created
  // mid-season doesn't play the events that already teed off). If none, the app admin adds one.
  r = await call('admin', '/api/commissioner/season-events');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  jar.playTid = r.json.events.find((e) => !e.locked && e.status === 'played')?.tournamentId;
  if (!jar.playTid) {
    jar.playTid = 'masters';
    r = await call('admin', '/api/commissioner/season-events', 'POST', { tournamentId: 'masters', season: r.json.season, skipped: false });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  }
});

await check('sign-up needs first and last name; joining by code works', async () => {
  let r = await call('x', '/api/auth/register', 'POST', { firstName: 'Only', lastName: '', email: email('x'), password: 'password123' });
  assert.equal(r.status, 400);
  r = await call('bob', '/api/auth/register', 'POST', { firstName: 'Bob', lastName: 'Birdie', email: email('bob'), phone: '(555) 000-0002', password: 'password123', joinCode: jar.code });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.user.displayName, 'Bob Birdie');
  assert.equal(r.json.pool.id, jar.leagueId);
  assert.equal(r.json.pool.role, 'member');
  assert.equal(r.json.user.phone, '+15550000002');
  jar.bobId = r.json.user.id;
});

await check('a mobile number is optional; it can be added, skipped or removed; commissioners see members\' numbers', async () => {
  let r = await call('nophone', '/api/auth/register', 'POST', { firstName: 'No', lastName: 'Phone', email: email('nophone'), password: 'password123' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.user.phone, null);
  assert.equal(r.json.user.phoneDeclined, true, 'left blank on sign-up: not asked again');
  assert.equal((await call('nophone', '/api/account/phone', 'PATCH', { phone: '12' })).status, 400);
  r = await call('nophone', '/api/account/phone', 'PATCH', { phone: '5550000077' });
  assert.equal(r.json.user.phone, '+15550000077');
  assert.equal(r.json.user.phoneDeclined, undefined);
  r = await call('nophone', '/api/account/phone', 'PATCH', { phone: '' });
  assert.equal(r.json.user.phone, null);
  assert.equal(r.json.user.phoneDeclined, true);
  r = await call('nophone', '/api/account/phone', 'PATCH', { skip: true });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.phoneDeclined, true);
  const admin = await call('admin', '/api/auth/session');
  assert.equal(admin.json.entries.find((e) => e.id === jar.bobId)?.phone, '+15550000002');
  assert.equal((await call('bob', '/api/commissioner/member-phone', 'PATCH', { phones: { [jar.bobId]: '5551112222' } })).status, 400);
  const bob = await call('bob', '/api/auth/session');
  assert.equal(bob.json.entries.find((e) => e.id === jar.bobId)?.phone, undefined);
});

await check('Message Your Pool: app notification, who opened it, and texts', async () => {
  assert.equal((await call('bob', `/api/commissioner/outreach?tournament=${jar.playTid}`)).status, 400, 'members cannot use it');
  let r = await call('admin', `/api/commissioner/outreach?tournament=${jar.playTid}`);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  let bob = r.json.members.find((m) => m.id === jar.bobId);
  assert.equal(bob.canPush, false);
  assert.equal(bob.phone, '+15550000002');
  assert.equal(r.json.push, null);
  assert.equal((await call('admin', '/api/commissioner/outreach', 'POST', { tournamentId: jar.playTid, action: 'push', title: 'Picks', body: 'Open' })).status, 400, 'no one can get notifications yet');
  assert.equal((await call('bob', '/api/push/register', 'POST', { token: 'ab'.repeat(32), platform: 'ios' })).status, 200);
  r = await call('admin', '/api/commissioner/outreach', 'POST', { tournamentId: jar.playTid, action: 'push', title: 'Picks', body: 'Open' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.push.recipients, 1);
  assert.equal(r.json.members.find((m) => m.id === jar.bobId).openedAt, null);
  assert.equal((await call('bob', '/api/push/opened', 'POST')).status, 200);
  r = await call('admin', '/api/commissioner/outreach', 'POST', { tournamentId: jar.playTid, action: 'text', memberIds: [jar.bobId, null] });
  bob = r.json.members.find((m) => m.id === jar.bobId);
  assert.ok(bob.openedAt, 'opened after the member opened the app');
  assert.ok(bob.textedAt);
  assert.ok(r.json.groupTextedAt);
  r = await call('admin', `/api/commissioner/outreach?tournament=${jar.playTid === 'pga' ? 'us-open' : 'pga'}`);
  assert.equal(r.json.push, null, 'each tournament is separate');
  r = await call('admin', '/api/commissioner/outreach', 'POST', { tournamentId: jar.playTid, action: 'clear' });
  assert.equal(r.json.members.find((m) => m.id === jar.bobId).textedAt, null);
  await call('bob', '/api/push/register', 'DELETE', { token: 'ab'.repeat(32) });
});

await check('a commissioner adds a member without a phone; they are asked for it at first sign-in', async () => {
  const body = { displayName: 'Added Member', email: email('added'), password: 'password123' };
  assert.equal((await call('bob', '/api/commissioner/members', 'POST', body)).status, 403, 'members cannot add members');
  let r = await call('admin', '/api/commissioner/members', 'POST', body);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.member.phone, null);
  r = await call('added', '/api/auth/login', 'POST', { email: body.email, password: body.password });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.pool.id, jar.leagueId);
  assert.equal(r.json.user.phone, null, 'the app shows "Add your mobile number"');
  r = await call('added', '/api/account/phone', 'PATCH', { phone: '5550000003' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.user.phone, '+15550000003');
  // A wrong number typed by the commissioner is still refused rather than dropped.
  r = await call('admin', '/api/commissioner/members', 'POST', { ...body, email: email('added2'), phone: '123' });
  assert.equal(r.status, 400);
});

await check('members are kept out of commissioner and admin tools', async () => {
  assert.equal((await call('bob', '/api/commissioner/entry-fees', 'PATCH', { fees: { masters: 5 } })).status, 403);
  assert.equal((await call('bob', '/api/admin/leagues')).status, 401);
  assert.equal((await call('bob', '/api/commissioner/salary-overrides')).status, 403);
});

await check('Venmo and entry fees', async () => {
  let r = await call('admin', '/api/account/venmo', 'PATCH', { venmo: '@smoke-admin' });
  assert.equal(r.json.user.venmo, 'smoke-admin');
  r = await call('admin', '/api/commissioner/entry-fees', 'PATCH', { fees: { masters: 25 } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('bob', '/api/auth/session');
  assert.equal(r.json.pool.entryFees.masters, 25);
  assert.equal(r.json.pool.venmo.handle, 'smoke-admin');
  r = await call('bob', '/api/account/venmo', 'PATCH', { declined: true });
  assert.equal(r.json.user.venmoDeclined, true);
});

await check('picks save for the current season', async () => {
  const r = await call('bob', '/api/roster', 'POST', { tournamentId: 'open', roster: [1, 2, 3, 4, 5, 6], tieBreak: 280 });
  if (r.status === 403) return; // the event is in progress or locked right now
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(r.json.user.rosters.open, [1, 2, 3, 4, 5, 6]);
});

await check('payout plan: checked, saved, and works out the amounts', async () => {
  let r = await call('admin', '/api/commissioner/payout-plan', 'PATCH', { plan: { places: [{ mode: 'percent', value: 60 }, { mode: 'percent', value: 30 }], roundTo: 5 } });
  assert.equal(r.status, 400, 'percentages must add up to 100 or leave "the rest"');
  assert.equal((await call('bob', '/api/commissioner/payout-plan', 'PATCH', { plan: null })).status, 403);
  const plan = { places: [{ mode: 'percent', value: 67.5 }, { mode: 'rest', value: 0 }, { mode: 'fee', value: 2 }], roundTo: 5 };
  r = await call('admin', '/api/commissioner/payout-plan', 'PATCH', { plan });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(r.json.pool.payoutPlan, plan);
  r = await call('admin', '/api/commissioner/entry-fees', 'PATCH', { fees: { masters: 25, open: 30 } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('admin', '/api/auth/session');
  const info = r.json.pool.payoutInfo.open;
  assert.equal(info.pot, info.entries * 30);
  if (info.entries > 0) {
    // 1st is always paid the most; a pot big enough for the plan pays 3rd double their fee.
    const { first, second, third } = r.json.pool.payouts.open;
    assert.ok(first >= second && second >= third, JSON.stringify(r.json.pool.payouts.open));
    if (info.entries >= 8) assert.equal(third, 60);
    if (info.entries === 1) assert.deepEqual([first, second, third], [info.pot, 0, 0]);
  }
  // Exact amounts for one tournament override the plan, and can be cleared.
  r = await call('admin', '/api/commissioner/payouts', 'PATCH', { tournamentId: 'open', first: 100, second: 50, third: 0 });
  assert.equal(r.json.pool.payouts.open.first, 100);
  assert.equal(r.json.pool.payoutInfo.open.manual, true);
  r = await call('admin', '/api/commissioner/payouts', 'PATCH', { tournamentId: 'open', usePlan: true });
  assert.equal(r.json.pool.payoutInfo.open.manual, false);
  r = await call('admin', '/api/commissioner/entry-fees', 'PATCH', { paymentNote: 'Cash or Zelle' });
  assert.equal(r.json.pool.paymentNote, 'Cash or Zelle');
});

await check('entry fee tracking: member says paid, commissioner confirms', async () => {
  let r = await call('bob', '/api/entry-payments', 'POST', { tournamentId: jar.playTid, paid: true });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.pool.entryPayments[jar.playTid][jar.bobId], 'reported');
  r = await call('admin', '/api/auth/session');
  assert.equal(r.json.pool.entryPayments[jar.playTid][jar.bobId], 'reported');
  r = await call('admin', '/api/commissioner/entry-payments', 'PATCH', { tournamentId: jar.playTid, userId: jar.bobId, status: 'confirmed' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  // Taking back "I paid" doesn't undo the commissioner's confirmation.
  r = await call('bob', '/api/entry-payments', 'POST', { tournamentId: jar.playTid, paid: false });
  assert.equal(r.json.pool.entryPayments[jar.playTid][jar.bobId], 'confirmed');
  assert.equal((await call('bob', '/api/commissioner/entry-payments', 'PATCH', { tournamentId: jar.playTid, userId: jar.bobId, status: null })).status, 403);
});

await check('push notification tokens register and unregister', async () => {
  const token = 'ab'.repeat(32);
  assert.equal((await call('bob', '/api/push/register', 'POST', { token: 'not-a-token' })).status, 400);
  assert.equal((await call('bob', '/api/push/register', 'POST', { token, platform: 'ios' })).status, 200);
  assert.equal((await call('bob', '/api/push/register', 'DELETE', { token })).status, 200);
  assert.equal((await call('nobody', '/api/push/register', 'POST', { token })).status, 401);
});

await check('first-time app tips: new accounts get them, seen tips are saved, can turn off and reset', async () => {
  let r = await call('bob', '/api/auth/session');
  assert.deepEqual(r.json.user.tips, { off: false, seen: [] });
  r = await call('bob', '/api/account/tips', 'PATCH', { seen: ['welcome', 'live-member'] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.tips.seen, ['welcome', 'live-member']);
  r = await call('bob', '/api/account/tips', 'PATCH', { seen: ['Bad Id!'] });
  assert.deepEqual(r.json.tips.seen, ['welcome', 'live-member']);
  r = await call('bob', '/api/account/tips', 'PATCH', { off: true });
  assert.equal(r.json.tips.off, true);
  r = await call('bob', '/api/auth/session');
  assert.equal(r.json.user.tips.off, true);
  r = await call('bob', '/api/account/tips', 'PATCH', { reset: true });
  assert.deepEqual(r.json.tips, { off: false, seen: [] });
  assert.equal((await call('nobody', '/api/account/tips', 'PATCH', { off: true })).status, 401);
});

await check('one commissioner: hand over and back', async () => {
  let r = await call('admin', `/api/commissioner/members/${jar.bobId}`, 'PATCH', { role: 'commissioner' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('admin', '/api/auth/session');
  // Bob is now the league's one commissioner; the app admin keeps the commissioner's tools in
  // every league they view (their own membership is a regular member's now).
  assert.equal(r.json.pool.role, 'commissioner');
  assert.equal(r.json.pool.commissioners.length, 1);
  assert.equal(r.json.pool.commissioners[0].id, jar.bobId);
  // Only the app admin opens picks and locks lineups (for every league at once).
  assert.equal((await call('bob', '/api/commissioner/lineup-lock', 'PATCH', { tournamentId: 'masters', picksOpen: true })).status, 403);
  assert.equal((await call('bob', '/api/commissioner/lineup-lock', 'PATCH', { tournamentId: 'masters', locked: true })).status, 403);
  const opened = await call('admin', '/api/commissioner/lineup-lock', 'PATCH', { tournamentId: 'masters', picksOpen: true });
  assert.equal(opened.status, 200, JSON.stringify(opened.json));
  assert.equal(opened.json.pool.picksOpen.masters, true);
  const closed = await call('admin', '/api/commissioner/lineup-lock', 'PATCH', { tournamentId: 'masters', picksOpen: false });
  assert.equal(closed.json.pool.picksOpen.masters, false);
  r = await call('bob', `/api/commissioner/members/${r.json.user.id}`, 'PATCH', { role: 'commissioner' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

await check('tournaments this season: a new league plays only the events still to come', async () => {
  assert.equal((await call('bob', '/api/commissioner/season-events')).status, 403, 'members cannot use it');
  let r = await call('admin', '/api/commissioner/season-events');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  jar.season = r.json.season;
  assert.equal(r.json.events.length, 5);
  for (const e of r.json.events) {
    // Created just now: an event whose picks already locked teed off before the league existed.
    assert.equal(e.status, e.locked ? 'before_start' : 'played', `${e.tournamentId} ${e.status}`);
  }
  // An earlier season was entirely before this league.
  r = await call('admin', `/api/commissioner/season-events?season=${jar.season - 1}`);
  for (const e of r.json.events) if (e.locked) assert.equal(e.status, 'before_start', `${e.tournamentId} ${jar.season - 1}`);
  const session = await call('bob', '/api/auth/session');
  const before = session.json.pool.seasonEvents?.[jar.season - 1] ?? {};
  assert.ok(Object.values(before).every((s) => s === 'before_start'), 'members see which events are before the league started');
});

await check('skip / un-skip: allowed before picks lock, fixed after; skipped events take no picks', async () => {
  // A commissioner who isn't the app admin (the app admin can override the rules).
  let r = await call('sam', '/api/auth/register', 'POST', { firstName: 'Sam', lastName: 'Draw', email: email('sam'), phone: '5550000009', password: 'password123', joinCode: jar.code });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const samId = r.json.user.id;
  const adminId = (await call('admin', '/api/auth/session')).json.user.id;
  assert.equal((await call('admin', `/api/commissioner/members/${samId}`, 'PATCH', { role: 'commissioner' })).status, 200);
  try {
    r = await call('sam', '/api/commissioner/season-events');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const open = r.json.events.find((e) => !e.locked && e.status === 'played');
    if (open) {
      const tid = open.tournamentId;
      r = await call('sam', '/api/commissioner/season-events', 'POST', { tournamentId: tid, season: jar.season, skipped: true });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.pool.seasonEvents[jar.season][tid], 'skipped');
      // No picks, entry fee or reminders for a skipped event.
      r = await call('bob', '/api/roster', 'POST', { tournamentId: tid, roster: [1, 2, 3, 4, 5, 6], tieBreak: 280 });
      assert.equal(r.status, 403, JSON.stringify(r.json));
      assert.match(r.json.error, /isn't playing/);
      r = await call('bob', '/api/entry-payments', 'POST', { tournamentId: tid, paid: true });
      assert.notEqual(r.status, 200, 'no entry fee for a skipped event');
      r = await call('bob', '/api/auth/session');
      assert.equal(r.json.pool.payouts[tid], undefined, 'no payouts for a skipped event');
      // Members can't skip; the commissioner can bring it back before it locks.
      assert.equal((await call('bob', '/api/commissioner/season-events', 'POST', { tournamentId: tid, skipped: false })).status, 403);
      r = await call('sam', '/api/commissioner/season-events', 'POST', { tournamentId: tid, season: jar.season, skipped: false });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.pool.seasonEvents[jar.season]?.[tid], undefined);
    }
    // After the lock it's fixed (a finished season, or this season's events that already teed off).
    r = await call('sam', '/api/commissioner/season-events', 'POST', { tournamentId: 'open', season: jar.season - 1, skipped: false });
    assert.equal(r.status, 400, JSON.stringify(r.json));
    const locked = (await call('sam', '/api/commissioner/season-events')).json.events.find((e) => e.locked);
    if (locked) {
      r = await call('sam', '/api/commissioner/season-events', 'POST', { tournamentId: locked.tournamentId, season: jar.season, skipped: locked.status === 'played' });
      assert.equal(r.status, 400, JSON.stringify(r.json));
      assert.match(r.json.error, /locked|before your league started/);
    }
    assert.equal((await call('sam', '/api/commissioner/season-events', 'POST', { tournamentId: 'nope', skipped: true })).status, 400);
  } finally {
    assert.equal((await call('sam', `/api/commissioner/members/${adminId}`, 'PATCH', { role: 'commissioner' })).status, 200);
  }
  // The app admin can override: bring back last season's Masters and PGA (before this league started).
  for (const tid of ['masters', 'pga']) {
    r = await call('admin', '/api/commissioner/season-events', 'POST', { tournamentId: tid, season: 2026, skipped: false });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  }
  assert.equal((await call('sam', '/api/leagues/leave', 'POST', { leagueId: jar.leagueId })).status, 200);
});

await check('a before-start event saves no results and stays out of league history', async () => {
  const standings = [{ place: 1, name: 'Bob Birdie', points: 100, holesRemaining: 0, tieBreak: 280, golfers: [] }];
  let r = await call('bob', '/api/standings-archive', 'POST', { tournamentId: 'players', year: 2026, standings });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.skipped, 'not played by this league');
  r = await call('bob', '/api/standings-archive?tournamentId=players');
  assert.ok(!r.json.years.includes(2026));
});

await check('Past Results are kept per league', async () => {
  const standings = [{ place: 1, name: 'Bob Birdie', points: 100, holesRemaining: 0, tieBreak: 280, golfers: [] }];
  let r = await call('bob', '/api/standings-archive', 'POST', { tournamentId: 'masters', year: 2026, standings });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('bob', '/api/standings-archive?tournamentId=masters&year=2026');
  assert.equal(r.json.available, true);
  r = await call('carl', '/api/auth/register', 'POST', { firstName: 'Carl', lastName: 'Chip', email: email('carl'), phone: '+1 555 000 0003', password: 'password123' });
  assert.equal(r.status, 200);
  r = await call('carl', '/api/standings-archive?tournamentId=masters&year=2026');
  assert.notEqual(r.json?.available, true, "another league's results must not show");
});

await check('season championship and league history', async () => {
  const plan = { places: [{ mode: 'percent', value: 70 }, { mode: 'rest', value: 0 }], roundTo: 5 };
  let r = await call('admin', '/api/commissioner/season', 'PATCH', { enabled: true, fee: 20, plan });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.pool.seasonFee, 20);
  assert.deepEqual(r.json.pool.seasonPayoutPlan, plan);
  assert.equal((await call('bob', '/api/commissioner/season', 'PATCH', { enabled: false, fee: null, plan: null })).status, 403);
  r = await call('bob', '/api/standings-archive', 'POST', { tournamentId: 'pga', year: 2026, standings: [{ id: jar.bobId, place: 1, name: 'Bob Birdie', points: 90, holesRemaining: 0, tieBreak: 280, golfers: [] }] });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('bob', '/api/league-history');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const pga = r.json.events.find((e) => e.tournamentId === 'pga' && e.season === 2026);
  assert.equal(pga.standings[0].id, jar.bobId, 'member ids are kept in Past Results');
  assert.ok(r.json.events.some((e) => e.tournamentId === 'masters'));
  assert.equal(pga.standings[0].golfers, undefined, 'history leaves out golfer detail');
});

await check('a member can leave; the commissioner must hand over first', async () => {
  let r = await call('admin', '/api/leagues/leave', 'POST', { leagueId: jar.leagueId });
  assert.equal(r.status, 400);
  r = await call('bob', '/api/leagues/leave', 'POST', { leagueId: jar.leagueId });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call('bob', '/api/auth/session');
  assert.equal(r.json.pool, null);
});

await check('a commissioner can add a member without knowing their mobile number', async () => {
  const r = await call('admin', '/api/commissioner/members', 'POST', { displayName: 'Added Member', email: `added-${Date.now()}@example.com`, password: 'password123' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const bad = await call('admin', '/api/commissioner/members', 'POST', { displayName: 'Bad Phone', email: `badphone-${Date.now()}@example.com`, password: 'password123', phone: '12' });
  assert.equal(bad.status, 400);
});

await check('failed sign-ins are limited', async () => {
  const target = email('bob');
  let last;
  for (let i = 0; i < 11; i++) last = await call('guess', '/api/auth/login', 'POST', { email: target, password: `wrong-${i}` });
  assert.equal(last.status, 429);
});

if (SUPPORT_TOKEN) {
  const support = (path, body, token = SUPPORT_TOKEN) =>
    call('support', `/api/admin/support${path}`, body ? 'POST' : 'GET', body, { Authorization: `Bearer ${token}` });

  await check('support lookup and actions need the support key', async () => {
    assert.equal((await support(`?email=${encodeURIComponent(email('bob'))}`, undefined, 'wrong-token-wrong-token')).status, 401);
    assert.equal((await support('/actions/clear-lockout', { email: email('bob') }, 'wrong-token-wrong-token')).status, 401);
    assert.equal((await call('bob', '/api/admin/support/actions/send-password-reset', 'POST', { email: email('bob') })).status, 401, 'a signed-in member is not enough');
    assert.equal((await support('/actions/clear-lockout', {})).status, 400);
    const r = await support('/actions/clear-lockout', { email: email('nobody-here') });
    assert.equal(r.status, 404);
    assert.equal(r.json.outcome, 'not_found');
  });

  await check('support lookup shows the sign-in pause; clear-lockout lifts it once', async () => {
    let r = await support(`?email=${encodeURIComponent(email('bob'))}`);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.signIn.paused, true, 'paused by the failed sign-ins above');
    r = await support('/actions/clear-lockout', { email: email('bob'), thread: 'smoke-thread' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.outcome, 'cleared');
    r = await support('/actions/clear-lockout', { email: email('bob'), thread: 'smoke-thread' });
    assert.equal(r.json.outcome, 'not_paused', 'repeating it changes nothing');
    r = await call('bob', '/api/auth/login', 'POST', { email: email('bob'), password: 'password123' });
    assert.equal(r.status, 200, 'can sign in again');
    r = await support(`?email=${encodeURIComponent(email('bob'))}`);
    assert.equal(r.json.signIn.paused, false);
    assert.ok(r.json.supportActions.some((a) => a.action === 'clear-lockout' && a.outcome === 'cleared' && a.thread === 'smoke-thread'), 'logged');
  });

  await check('support email actions only go to the account itself (skipped without email set up)', async () => {
    let r = await support('/actions/resend-verification', { email: email('bob') });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.outcome, 'already_verified');
    r = await support('/actions/send-password-reset', { email: email('bob') });
    assert.ok([200, 503].includes(r.status), JSON.stringify(r.json));
    assert.ok(['sent', 'already_sent', 'just_sent', 'email_not_configured'].includes(r.json.outcome), r.json.outcome);
    r = await support('/actions/check-purchases', { email: email('bob') });
    assert.ok([200, 503].includes(r.status), JSON.stringify(r.json));
  });

  // ── Confirm-link actions: they only email a link; the owner confirms on /support/confirm ──
  const LINK_ACTIONS = ['request-account-deletion', 'request-email-change', 'request-commissioner-handover', 'request-apply-pass'];
  // Emailed when email is set up; otherwise the link is recorded but nobody gets it.
  const linkOutcome = (r) => {
    assert.ok(['link_sent', 'email_not_configured'].includes(r.json?.outcome), JSON.stringify(r.json));
  };

  await check('confirm-link actions need the support key', async () => {
    for (const action of LINK_ACTIONS) {
      assert.equal((await support(`/actions/${action}`, { email: email('bob') }, 'wrong-token-wrong-token')).status, 401, action);
      assert.equal((await call('bob', `/api/admin/support/actions/${action}`, 'POST', { email: email('bob') })).status, 401, action);
      const r = await support(`/actions/${action}`, { email: email('nobody-here') });
      assert.equal(r.json.outcome, 'not_found', action);
    }
  });

  let sql = null;
  if (DATABASE_URL) {
    const { default: postgres } = await import('postgres');
    sql = postgres(DATABASE_URL, { max: 2, onnotice: () => {} });
  }

  if (sql) {
    const sha256 = (value) => createHash('sha256').update(value).digest('hex');
    // The newest live link of this kind for the account. Its real token only goes out by email, so
    // the test gives it one it knows (only the hash is stored).
    const takeLink = async (userId, kind) => {
      const [row] = await sql`
        select id from support_confirmations where user_id = ${userId} and action = ${kind} and used_at is null
        order by id desc limit 1`;
      assert.ok(row, `a ${kind} link was recorded`);
      const token = randomBytes(32).toString('hex');
      await sql`update support_confirmations set token_hash = ${sha256(token)} where id = ${row.id}`;
      return { id: row.id, token };
    };
    const openLink = async (token) => {
      const res = await fetch(`${BASE}/support/confirm?token=${token}`);
      return { status: res.status, html: await res.text() };
    };
    const pressConfirm = async (token, step = 'confirm', code = '') => {
      const res = await fetch(`${BASE}/support/confirm`, { method: 'POST', body: new URLSearchParams({ token, step, code }) });
      return { status: res.status, html: await res.text() };
    };
    const register = async (who, first, last, joinCode) => {
      const r = await call(who, '/api/auth/register', 'POST', { firstName: first, lastName: last, email: email(who), phone: '5550000009', password: 'password123', ...(joinCode ? { joinCode } : {}) });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      return r.json.user.id;
    };
    const signsIn = async (address) => (await call('probe', '/api/auth/login', 'POST', { email: address, password: 'password123' })).status === 200;
    // A league the admin makes and hands to `commissioner` (who must already have joined).
    const leagueFor = async (name) => {
      const r = await call('admin', '/api/leagues', 'POST', { name });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      return { id: r.json.pool.id, code: r.json.pool.joinCode };
    };
    const handTo = async (memberId) => {
      const r = await call('admin', `/api/commissioner/members/${memberId}`, 'PATCH', { role: 'commissioner' });
      assert.equal(r.status, 200, JSON.stringify(r.json));
    };
    const roleIn = async (leagueId, userId) => (await sql`select role from league_members where league_id = ${leagueId} and user_id = ${userId}`)[0]?.role;

    await check('request-account-deletion: link only; opening it changes nothing; confirming deletes once', async () => {
      const erinId = await register('erin', 'Erin', 'Eagle');
      let r = await support('/actions/request-account-deletion', { email: email('erin'), thread: 'smoke-v3' });
      linkOutcome(r);
      assert.ok(await signsIn(email('erin')), 'nothing deleted by the request');
      const { id, token } = await takeLink(erinId, 'delete-account');
      const [row] = await sql`select thread, expires_at, created_at from support_confirmations where id = ${id}`;
      assert.equal(row.thread, 'smoke-v3');
      assert.ok(Math.abs(row.expires_at - row.created_at - 24 * 3600_000) < 60_000, 'good for 24 hours');

      let p = await openLink(token);
      assert.equal(p.status, 200);
      assert.match(p.html, /Delete your account\?/);
      assert.match(p.html, /<form method="post"/);
      p = await openLink(token);
      assert.ok(await signsIn(email('erin')), 'opening the link (GET) deletes nothing');
      assert.equal((await sql`select used_at from support_confirmations where id = ${id}`)[0].used_at, null);

      assert.equal((await pressConfirm('ab'.repeat(32))).status, 404, 'an unknown token does nothing');
      assert.match((await openLink('not-a-token')).html, /isn&#39;t valid/);

      p = await pressConfirm(token);
      assert.equal(p.status, 200, p.html);
      assert.match(p.html, /Your account is deleted/);
      assert.equal(await signsIn(email('erin')), false, 'deleted');
      assert.equal((await pressConfirm(token)).status, 404, 'single use');
    });

    await check('confirm links expire, and a newer request replaces the older link', async () => {
      const halId = await register('hal', 'Hal', 'Hazard');
      linkOutcome(await support('/actions/request-account-deletion', { email: email('hal') }));
      const first = await takeLink(halId, 'delete-account');
      linkOutcome(await support('/actions/request-account-deletion', { email: email('hal') }));
      const second = await takeLink(halId, 'delete-account');
      let p = await pressConfirm(first.token);
      assert.match(p.html, /This link was replaced/);
      await sql`update support_confirmations set expires_at = now() - interval '1 minute' where id = ${second.id}`;
      p = await openLink(second.token);
      assert.match(p.html, /This link has expired/);
      p = await pressConfirm(second.token);
      assert.match(p.html, /This link has expired/);
      assert.ok(await signsIn(email('hal')), 'nothing deleted');
    });

    await check('request-commissioner-handover: guards, then hand over only on confirm', async () => {
      const league = await leagueFor(`Handover Smoke ${unique}`);
      const fayId = await register('fay', 'Fay', 'Fringe', league.code);
      const gusId = await register('gus', 'Gus', 'Green', league.code);
      await handTo(fayId);
      const leagueName = `Handover Smoke ${unique}`;

      let r = await support('/actions/request-account-deletion', { email: email('fay') });
      assert.equal(r.json.outcome, 'must_hand_over', JSON.stringify(r.json));
      r = await support('/actions/request-commissioner-handover', { email: email('gus'), league: leagueName, newCommissioner: 'Fay Fringe' });
      assert.equal(r.json.outcome, 'not_commissioner', JSON.stringify(r.json));
      r = await support('/actions/request-commissioner-handover', { email: email('fay'), league: leagueName, newCommissioner: 'Nobody Here' });
      assert.equal(r.json.outcome, 'not_member', JSON.stringify(r.json));
      r = await support('/actions/request-commissioner-handover', { email: email('fay'), league: 'No Such League', newCommissioner: 'Gus Green' });
      assert.equal(r.json.outcome, 'league_not_found', JSON.stringify(r.json));
      r = await support('/actions/request-commissioner-handover', { email: email('fay'), league: leagueName });
      assert.equal(r.json.outcome, 'bad_request');

      r = await support('/actions/request-commissioner-handover', { email: email('fay'), league: leagueName.toUpperCase(), newCommissioner: 'gus green', thread: 'smoke-v3' });
      linkOutcome(r);
      const { token } = await takeLink(fayId, 'hand-over');
      let p = await openLink(token);
      assert.match(p.html, /Make Gus Green the commissioner\?/);
      assert.equal(await roleIn(league.id, fayId), 'commissioner', 'opening the link changes nothing');
      assert.equal(await roleIn(league.id, gusId), 'member');

      p = await pressConfirm(token);
      assert.match(p.html, /Gus is now the commissioner/, p.html);
      assert.equal(await roleIn(league.id, gusId), 'commissioner');
      assert.equal(await roleIn(league.id, fayId), 'member');
      p = await pressConfirm(token);
      assert.match(p.html, /already used/);

      r = await support(`?email=${encodeURIComponent(email('fay'))}`);
      assert.ok(r.json.supportActions.some((a) => a.action === 'request-commissioner-handover' && a.outcome === 'confirmed' && a.thread === 'smoke-v3'), 'logged');
      r = await support('/actions/request-commissioner-handover', { email: email('fay'), league: leagueName, newCommissioner: 'Gus Green' });
      assert.equal(r.json.outcome, 'not_commissioner', 'no longer the commissioner');
    });

    await check('request-email-change: link to the old address, code to the new one, then the change', async () => {
      const ivyId = await register('ivy', 'Ivy', 'Iron');
      let r = await support('/actions/request-email-change', { email: email('ivy') });
      assert.equal(r.status, 400);
      r = await support('/actions/request-email-change', { email: email('ivy'), newEmail: 'not an email' });
      assert.equal(r.json.outcome, 'bad_request');
      r = await support('/actions/request-email-change', { email: email('ivy'), newEmail: email('ivy').toUpperCase() });
      assert.equal(r.json.outcome, 'same_email');
      r = await support('/actions/request-email-change', { email: email('ivy'), newEmail: email('bob') });
      assert.equal(r.json.outcome, 'email_in_use');
      r = await support('/actions/request-email-change', { email: email('ivy'), newEmail: ADMIN_EMAIL });
      assert.ok(['email_in_use', 'not_allowed'].includes(r.json.outcome), r.json.outcome);

      const newAddress = email('ivy-new');
      linkOutcome(await support('/actions/request-email-change', { email: email('ivy'), newEmail: newAddress }));
      const { id, token } = await takeLink(ivyId, 'change-email');
      let p = await openLink(token);
      assert.match(p.html, /Change your sign-in email\?/);
      p = await pressConfirm(token);
      assert.match(p.html, /Enter the code/, p.html);
      assert.ok(await signsIn(email('ivy')), 'still the old address until the code is entered');
      p = await openLink(token);
      assert.match(p.html, /Enter the code/, 'reopening the link goes back to the code');

      // The code went to the new address; give it one the test knows.
      await sql`update support_confirmations set payload = payload || ${sql.json({ codeHash: sha256(`${id}:123456`) })} where id = ${id}`;
      p = await pressConfirm(token, 'code', '000000');
      assert.match(p.html, /isn&#39;t right/);
      assert.ok(await signsIn(email('ivy')));
      p = await pressConfirm(token, 'code', '123456');
      assert.match(p.html, /Your sign-in email is changed/, p.html);
      const [user] = await sql`select email, email_verified_at from users where id = ${ivyId}`;
      assert.equal(user.email, newAddress);
      assert.ok(user.email_verified_at);
      assert.equal(await signsIn(email('ivy')), false);
      assert.ok(await signsIn(newAddress));
      assert.equal((await call('ivy', '/api/auth/session')).json.user, null, 'signed out everywhere');
      assert.match((await pressConfirm(token, 'code', '123456')).html, /already used/);
    });

    await check('the season pass is paid back evenly over the tournaments the league plays', async () => {
      const league = await leagueFor(`Payback ${unique}`);
      const [admin] = await sql`select id from users where email = ${ADMIN_EMAIL}`;
      const now = new Date();
      const passSeason = now.getUTCMonth() >= 8 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
      await sql`update leagues set plan = 'small', member_limit = 12, paid_season = ${passSeason} where id = ${league.id}`;
      await sql`insert into league_purchases (id, user_id, product_id, store, league_id, action, season, redeemed_at)
        values (${`smoke-payback-${unique}`}, ${admin.id}, 'gmp.season.12', 'app_store', ${league.id}, 'renew', ${passSeason}, now())`;
      let r = await call('admin', '/api/auth/session');
      assert.equal(r.json.pool.id, league.id);
      const payback = r.json.pool.passPayback;
      assert.ok(payback, 'the commissioner sees the payback plan');
      assert.equal(payback.paid, 24.99);
      const sum = (shares) => Object.values(shares).reduce((a, b) => a + b, 0);
      // Only tournaments still to come this season are played by a brand-new league.
      const played = Object.keys(payback.shares);
      assert.equal(sum(payback.shares), 25, JSON.stringify(payback));
      // Skip one: the full $25 is split over one fewer tournament, and nothing comes from the skipped one.
      const skip = played.find((tid) => (r.json.pool.seasonEvents?.[passSeason]?.[tid] ?? null) === null);
      const res = await call('admin', '/api/commissioner/season-events', 'POST', { tournamentId: skip, season: passSeason, skipped: true });
      if (res.status === 200) {
        r = await call('admin', '/api/auth/session');
        const after = r.json.pool.passPayback;
        assert.equal(after.shares[skip], undefined, JSON.stringify(after));
        assert.equal(Object.keys(after.shares).length, played.length - 1);
        assert.equal(sum(after.shares), 25, JSON.stringify(after));
        const amounts = Object.values(after.shares);
        assert.ok(Math.max(...amounts) - Math.min(...amounts) <= 1, 'even, to the dollar');
      }
      // Members never see it.
      await register('pip', 'Pip', 'Pitch', league.code);
      r = await call('pip', '/api/auth/session');
      assert.equal(r.json.pool.passPayback, undefined);
    });

    if (REVENUECAT_MOCK_PORT) {
      await check('request-apply-pass: only an unused pass the commissioner can use, asks when unsure, applies on confirm', async () => {
        const joId = await register('jo', 'Jo', 'Jigger');
        const joinLeague = async (who, code) => assert.equal((await call(who, '/api/pool/join', 'POST', { joinCode: code })).status, 200);
        // Jo joins two leagues by code and runs them; they're paid leagues whose pass has expired.
        const a = await leagueFor(`Pass A ${unique}`);
        await joinLeague('jo', a.code);
        await handTo(joId);
        const b = await leagueFor(`Pass B ${unique}`);
        await joinLeague('jo', b.code);
        await handTo(joId);
        await sql`update leagues set plan = 'six', member_limit = 6, paid_season = null where id in ${sql([a.id, b.id])}`;

        let r = await support('/actions/request-apply-pass', { email: email('jo') });
        assert.equal(r.json.outcome, 'no_unused_pass', JSON.stringify(r.json));
        revenueCat.set(joId, { 'gmp.season.6': [{ id: `smoke-pur-${unique}`, store: 'app_store', purchase_date: new Date().toISOString() }] });
        revenueCat.set(jar.bobId, { 'gmp.season.6': [{ id: `smoke-pur-bob-${unique}`, store: 'app_store', purchase_date: new Date().toISOString() }] });

        r = await support('/actions/request-apply-pass', { email: email('bob') });
        assert.equal(r.json.outcome, 'not_commissioner', JSON.stringify(r.json));
        r = await support('/actions/request-apply-pass', { email: email('bob'), league: `Pass A ${unique}` });
        assert.equal(r.json.outcome, 'league_not_found', JSON.stringify(r.json));
        r = await support('/actions/request-apply-pass', { email: email('jo') });
        assert.equal(r.json.outcome, 'choose', JSON.stringify(r.json));
        assert.equal(r.json.options.length, 2);
        r = await support('/actions/request-apply-pass', { email: email('jo'), league: a.id, purchase: 'no-such-purchase' });
        assert.equal(r.json.outcome, 'no_unused_pass');

        r = await support('/actions/request-apply-pass', { email: email('jo'), league: `Pass A ${unique}` });
        linkOutcome(r);
        const { token } = await takeLink(joId, 'apply-pass');
        const p0 = await openLink(token);
        assert.match(p0.html, /Use your pass on Pass A/);
        const unpaid = async () => (await sql`select paid_season from leagues where id = ${a.id}`)[0].paid_season;
        assert.equal(await unpaid(), null, 'opening the link changes nothing');

        const p = await pressConfirm(token);
        assert.match(p.html, /Your pass is applied/, p.html);
        assert.ok((await unpaid()) >= 2026);
        const [purchase] = await sql`select league_id, redeemed_at from league_purchases where id = ${`smoke-pur-${unique}`}`;
        assert.equal(purchase.league_id, a.id);
        assert.ok(purchase.redeemed_at);
        r = await support('/actions/request-apply-pass', { email: email('jo'), league: `Pass B ${unique}` });
        assert.equal(r.json.outcome, 'no_unused_pass', 'the pass is used up');
      });
    } else {
      await check('request-apply-pass needs in-app purchases set up (skipped without the RevenueCat stand-in)', async () => {
        const r = await support('/actions/request-apply-pass', { email: email('bob') });
        assert.ok(['purchases_not_configured', 'no_unused_pass', 'not_commissioner'].includes(r.json.outcome), JSON.stringify(r.json));
      });
    }
    await sql.end();
  }
}

if (CRON_SECRET) {
  await check('the nightly Redis backup runs', async () => {
    const r = await call('cron', '/api/cron/backup-redis', 'GET', undefined, { Authorization: `Bearer ${CRON_SECRET}` });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  });

  await check('season reminders: dry run lists who would get a setup reminder, until setup is done', async () => {
    const cron = { Authorization: `Bearer ${CRON_SECRET}` };
    assert.equal((await call('cron', '/api/cron/renewal-reminders?dryRun=1')).status, 401);
    let r = await call('cron', '/api/cron/renewal-reminders?dryRun=1', 'GET', undefined, cron);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.dryRun, true);
    const lock = r.json.setup.playersLockAt;
    if (!lock) return; // no schedule for this season yet
    // A founder league handed to a regular commissioner, with nothing set up yet.
    r = await call('admin', '/api/leagues', 'POST', { name: `Setup Smoke ${unique}` });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const leagueId = r.json.pool.id;
    r = await call('dana', '/api/auth/register', 'POST', { firstName: 'Dana', lastName: 'Fairway', email: email('dana'), phone: '5550000004', password: 'password123', joinCode: r.json.pool.joinCode });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal((await call('admin', `/api/commissioner/members/${r.json.user.id}`, 'PATCH', { role: 'commissioner' })).status, 200);

    const at = (days) => `/api/cron/renewal-reminders?dryRun=1&now=${new Date(Date.parse(lock) - days * 86400000).toISOString()}`;
    const mine = (json) => json.setup.leagues.find((l) => l.leagueId === leagueId);
    r = await call('cron', at(40), 'GET', undefined, cron);
    assert.equal(r.json.setup.kind, null, 'nothing more than 4 weeks out');
    r = await call('cron', at(20), 'GET', undefined, cron);
    assert.equal(r.json.setup.kind, 'setup-4wk');
    let league = mine(r.json);
    assert.ok(league, JSON.stringify(r.json.setup));
    // No entry fees yet = a free league: only the season-pool question is left.
    assert.deepEqual(league.missing, ['season-pool']);
    assert.deepEqual(league.channels, ['push', 'email']);
    assert.ok(!r.json.setup.leagues.some((l) => l.leagueName.startsWith('Smoke League')), "the app admin's own leagues are left out");
    r = await call('cron', at(5), 'GET', undefined, cron);
    assert.equal(r.json.setup.kind, 'setup-10d');
    assert.equal((await call('cron', '/api/cron/renewal-reminders?dryRun=1&now=soon', 'GET', undefined, cron)).status, 400);

    // Finish the checklist step by step: the message names only what's left.
    await call('dana', '/api/commissioner/entry-fees', 'PATCH', { fees: { players: 20 } });
    r = await call('cron', at(20), 'GET', undefined, cron);
    assert.deepEqual(mine(r.json).missing, ['season-pool', 'payment', 'payouts']);
    // A skipped tournament's fee doesn't count, and its reminders move to the next one the league plays.
    const season = r.json.season;
    if ((await call('dana', '/api/commissioner/season-events', 'POST', { tournamentId: 'players', season, skipped: true })).status === 200) {
      r = await call('cron', at(20), 'GET', undefined, cron);
      // Its first tournament is now the Masters, more than 4 weeks away: no reminder yet.
      assert.equal(mine(r.json), undefined, JSON.stringify(mine(r.json)));
      const mastersLock = Date.parse(r.json.setup.playersLockAt) + 30 * 86400000; // well inside the Masters' 4-week window
      r = await call('cron', `/api/cron/renewal-reminders?dryRun=1&now=${new Date(mastersLock - 20 * 86400000).toISOString()}`, 'GET', undefined, cron);
      const entry = mine(r.json);
      if (entry) {
        assert.equal(entry.nextEvent.tournamentId, 'masters');
        assert.deepEqual(entry.missing, ['season-pool'], 'a free league once its only paid tournament is skipped');
      }
      assert.equal((await call('dana', '/api/commissioner/season-events', 'POST', { tournamentId: 'players', season, skipped: false })).status, 200);
    }
    await call('dana', '/api/commissioner/entry-fees', 'PATCH', { paymentNote: 'Cash to Dana' });
    await call('dana', '/api/commissioner/payout-plan', 'PATCH', { plan: { places: [{ mode: 'rest', value: 0 }], roundTo: 5 } });
    r = await call('cron', at(20), 'GET', undefined, cron);
    assert.deepEqual(mine(r.json).missing, ['season-pool']);
    assert.match(mine(r.json).push.body, /^Decide whether to run a season-long pool for the \d{4} season\./);
    assert.equal((await call('dana', '/api/commissioner/season', 'PATCH', { enabled: false, fee: null, plan: null })).status, 200);
    r = await call('cron', at(20), 'GET', undefined, cron);
    assert.equal(mine(r.json), undefined, 'set up: no reminder');
  });
}

revenueCatServer?.close();
console.log(`\n${passed} checks passed`);
