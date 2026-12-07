import { db, ensureSchema } from './db';
import { requireSupportRequest } from './admin-auth';
import { isEmailConfigured, sendNoticeEmail, sendPasswordResetEmail, sendVerificationCodeEmail } from './email';
import { parsePassProduct, tierInfo } from './league-passes';
import { LOGIN_MAX_PER_EMAIL, loginFailEmailKey } from './login-limits';
import {
  accountDeletionCheck,
  checkPassAction,
  clearPasswordResetThrottle,
  createEmailVerificationCode,
  createPasswordResetToken,
  isAppAdmin,
  listUnusedPasses,
  userDataBackend,
} from './pool-store';
import { normalizeEmail } from './pool-store-shared';
import redis from './redis';
import { purchasesConfigured } from './revenuecat';
import {
  cancelConfirmation,
  confirmEmail,
  createConfirmation,
  looksLikeEmail,
  passLabelFor,
  type ConfirmKind,
  type ConfirmPayload,
} from './support-confirm';
import { findSupportUser, type UserLookupRow } from './support-ref';

// Safe self-serve fixes for the support agent: POST /api/admin/support/actions/<name> with
// { ref?: "GMP-XXXXXX", email?: "<sign-in email>", thread?: "<Gmail thread id>" }.
//
// Anyone can email support claiming to be anyone, so every action here must be safe even when
// the sender is an impostor: it only ever sends something to the account's OWN sign-in email,
// lifts a short pause the person could wait out anyway, or reads state. Nothing here changes who
// owns or controls anything, or moves money or value. (See docs/support/AGENT.md.)
//
// The "request-..." actions are for changes that would matter if an impostor asked (delete the
// account, change its sign-in email, hand over a league, use a season pass). They check the change
// is allowed, then only email a single-use confirm link to the account's own sign-in email; the
// change happens when the owner opens it and presses the button (app/lib/support-confirm.ts).
// Extra body fields: newEmail (email change), league (id or name), newCommissioner (email or exact
// name of a member), purchase (purchase id of an unused pass).
//
// Every call is logged in support_actions (who, which account, which thread, outcome), limited per
// account per day and overall per hour, and repeat calls don't repeat the effect: emails already
// sent by support in the last 15 minutes aren't sent again. Replies are short JSON:
//   { ok, action, outcome, message, ... }  where `message` is safe to paraphrase to the customer.

// perDay: how many times the action may take effect for one account in 24 hours (`counts` lists
// the outcomes that count; harmless no-ops like "not paused" or "already sent" don't).
const SUPPORT_ACTIONS = {
  'clear-lockout': { perDay: 2, counts: ['cleared'] },
  'resend-verification': { perDay: 3, counts: ['sent'] },
  'send-password-reset': { perDay: 3, counts: ['sent'] },
  'check-purchases': { perDay: 10, counts: ['unused_passes', 'none_unused'] },
  'request-account-deletion': { perDay: 2, counts: ['link_sent'] },
  'request-email-change': { perDay: 2, counts: ['link_sent'] },
  'request-commissioner-handover': { perDay: 2, counts: ['link_sent'] },
  'request-apply-pass': { perDay: 2, counts: ['link_sent'] },
} as const;
export type SupportActionName = keyof typeof SUPPORT_ACTIONS;

const MAX_ACTIONS_PER_HOUR = 60; // across all accounts: a brake on a runaway agent
const REPEAT_WINDOW_MINUTES = 15;

type Result = { status: number; outcome: string; message: string; extra?: Record<string, unknown> };

async function logAction(input: { action: SupportActionName; userId: string | null; actor: string; thread: string | null; outcome: string; detail?: string }) {
  await db()`
    insert into support_actions (action, user_id, actor, thread, outcome, detail)
    values (${input.action}, ${input.userId}, ${input.actor}, ${input.thread}, ${input.outcome}, ${input.detail ?? null})
  `;
}

// The last time support did this action with this outcome for the account, within the window.
async function recentAction(userId: string, action: SupportActionName, outcomes: string[], minutes: number) {
  const [row] = await db()<{ created_at: Date }[]>`
    select created_at from support_actions
    where user_id = ${userId} and action = ${action} and outcome in ${db()(outcomes)}
      and created_at > now() - make_interval(mins => ${minutes})
    order by created_at desc limit 1
  `;
  return row?.created_at ?? null;
}

async function clearLockout(user: UserLookupRow): Promise<Result> {
  const key = loginFailEmailKey(user.email);
  const failed = Number((await redis.get(key)) ?? 0);
  if (failed < LOGIN_MAX_PER_EMAIL) {
    return {
      status: 200,
      outcome: 'not_paused',
      message: "Sign-in isn't paused for this account, so there was nothing to clear. If sign-in still fails, the password is wrong: use \"Forgot password\".",
      extra: { failedAttemptsLast15Min: failed },
    };
  }
  await redis.del(key);
  return {
    status: 200,
    outcome: 'cleared',
    message: 'The sign-in pause is lifted; they can try again now. After 10 more wrong passwords in 15 minutes it pauses again, so if they are unsure of the password they should use "Forgot password".',
    extra: { failedAttemptsCleared: failed },
  };
}

async function resendVerification(user: UserLookupRow): Promise<Result> {
  if (user.email_verified_at) {
    return { status: 200, outcome: 'already_verified', message: 'This email is already confirmed; no code is needed.' };
  }
  const recent = await recentAction(user.id, 'resend-verification', ['sent'], REPEAT_WINDOW_MINUTES);
  if (recent) {
    return { status: 200, outcome: 'already_sent', message: `Support already sent a new code at ${recent.toISOString()}; it is good for 30 minutes. Not sent again.` };
  }
  if (!isEmailConfigured()) {
    return { status: 503, outcome: 'email_not_configured', message: "Email sending isn't set up on this server, so nothing was sent." };
  }
  const code = await createEmailVerificationCode(user.id);
  if (!code) {
    return { status: 200, outcome: 'just_sent', message: 'A code was sent to this account in the last minute, so no new one was sent. It is good for 30 minutes.' };
  }
  try {
    await sendVerificationCodeEmail({ to: user.email, displayName: user.display_name, code });
  } catch (error) {
    console.error('Support: confirmation code email failed', error);
    return { status: 502, outcome: 'send_failed', message: "The email couldn't be sent right now. Nothing was sent." };
  }
  return {
    status: 200,
    outcome: 'sent',
    message: 'A new 6-digit confirmation code was emailed to the address they sign in with. It is good for 30 minutes and replaces any earlier code. They enter it in the app while signed in.',
  };
}

async function sendPasswordReset(user: UserLookupRow): Promise<Result> {
  const recent = await recentAction(user.id, 'send-password-reset', ['sent'], REPEAT_WINDOW_MINUTES);
  if (recent) {
    return { status: 200, outcome: 'already_sent', message: `Support already sent a reset email at ${recent.toISOString()}; it is good for 1 hour. Not sent again.` };
  }
  if (!isEmailConfigured()) {
    return { status: 503, outcome: 'email_not_configured', message: "Email sending isn't set up on this server, so nothing was sent." };
  }
  const reset = await createPasswordResetToken(user.email);
  if (!reset) {
    return { status: 200, outcome: 'just_sent', message: 'A reset email went to this account in the last minute, so no new one was sent. It is good for 1 hour.' };
  }
  try {
    await sendPasswordResetEmail({ to: reset.email, displayName: reset.displayName, token: reset.token, code: reset.code });
  } catch (error) {
    console.error('Support: password reset email failed', error);
    await clearPasswordResetThrottle(reset.email);
    return { status: 502, outcome: 'send_failed', message: "The email couldn't be sent right now. Nothing was sent." };
  }
  return {
    status: 200,
    outcome: 'sent',
    message: 'A password reset email (a 6-digit code and a link, both good for 1 hour) was sent to the address they sign in with. The password is unchanged until they use it.',
  };
}

function passLabel(productId: string) {
  const product = parsePassProduct(productId);
  if (!product) return productId;
  return product.kind === 'season'
    ? `Season pass, ${tierInfo(product.tier).label.toLowerCase()}`
    : `Upgrade from ${product.from} to ${product.to} members`;
}

async function checkPurchases(user: UserLookupRow): Promise<Result> {
  if (!purchasesConfigured()) {
    return { status: 503, outcome: 'purchases_not_configured', message: "In-app purchases aren't set up on this server, so nothing could be checked." };
  }
  // Same call the app makes when the purchase screen opens: records anything RevenueCat has that we
  // hadn't (idempotent), and lists what hasn't been used. Applying a pass stays with the buyer.
  const unused = await listUnusedPasses(user.id);
  const used = await db()<{ product_id: string; action: string | null; season: number | null; redeemed_at: Date; league: string | null }[]>`
    select p.product_id, p.action, p.season, p.redeemed_at, l.name as league
    from league_purchases p left join leagues l on l.id = p.league_id
    where p.user_id = ${user.id} and p.redeemed_at is not null
    order by p.redeemed_at desc limit 10
  `;
  return {
    status: 200,
    outcome: unused.length ? 'unused_passes' : 'none_unused',
    message: unused.length
      ? `${unused.length} paid pass(es) not used yet. They open the purchase screen in the iPhone app (signed in as this account) and tap "Use" on the unused pass.`
      : 'No paid-but-unused passes on this account.',
    extra: {
      unused: unused.map((p) => ({ pass: passLabel(p.product_id), purchasedAt: p.purchased_at?.toISOString() ?? null })),
      used: used.map((p) => ({ pass: passLabel(p.product_id), usedFor: p.action, season: p.season, league: p.league, at: p.redeemed_at.toISOString() })),
    },
  };
}

// ── Confirm-link actions ─────────────────────────────────────────────────────

type RequestBody = { newEmail?: unknown; league?: unknown; newCommissioner?: unknown; purchase?: unknown };
type Context = { body: RequestBody; thread: string | null };

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
const refuse = (outcome: string, message: string, extra?: Record<string, unknown>, status = 409): Result => ({ status, outcome, message, extra });

// Creates the link and emails it to the account's own sign-in email.
async function sendConfirmLink<K extends ConfirmKind>(user: UserLookupRow, kind: K, payload: ConfirmPayload[K], thread: string | null, what: string): Promise<Result> {
  const { id, token } = await createConfirmation({ userId: user.id, kind, payload, thread });
  if (!isEmailConfigured()) {
    // The link is recorded, but nobody has it, so it can never be used; it expires in 24 hours.
    return { status: 503, outcome: 'email_not_configured', message: "Email sending isn't set up on this server, so no link was sent. Nothing was changed." };
  }
  try {
    await sendNoticeEmail(confirmEmail(kind, payload, user, token));
  } catch (error) {
    console.error(`Support: ${kind} confirm email failed`, error);
    await cancelConfirmation(id);
    return { status: 502, outcome: 'send_failed', message: "The email couldn't be sent right now. Nothing was sent or changed." };
  }
  return {
    status: 200,
    outcome: 'link_sent',
    message: `A confirmation link was emailed to the address they sign in with. Nothing has changed yet: ${what} only when they open the link and press the button on the page. It works once, expires in 24 hours, and replaces any earlier link for the same request.`,
  };
}

type MembershipRow = { id: string; name: string; role: string; plan: string; members: number };

async function membershipsOf(userId: string) {
  return db()<MembershipRow[]>`
    select l.id, l.name, m.role, l.plan,
      (select count(*)::int from league_members x where x.league_id = l.id) as members
    from league_members m join leagues l on l.id = m.league_id
    where m.user_id = ${userId}
    order by m.joined_at asc
  `;
}

// The league the request names (by id or name, ignoring capitals and extra spaces) among the
// account's own leagues.
function findLeague(leagues: MembershipRow[], wanted: string) {
  return leagues.find((l) => l.id === wanted) ?? leagues.find((l) => sameName(l.name, wanted)) ?? null;
}

const leagueNotFound = (wanted: string, leagues: MembershipRow[]) =>
  refuse('league_not_found', `This account isn't in a league called "${wanted}". Nothing was sent.`, { leagues: leagues.map((l) => ({ league: l.name, role: l.role })) });

async function requestAccountDeletion(user: UserLookupRow, ctx: Context): Promise<Result> {
  if (isAppAdmin({ email: user.email })) {
    return refuse('not_allowed', 'This is an app admin account; it is never deleted through support. Escalate to Clayton.');
  }
  const check = await accountDeletionCheck(user.id);
  if (check.blockingLeague) {
    return refuse(
      'must_hand_over',
      `They're the commissioner of ${check.blockingLeague}, which has other members, so the account can't be deleted yet. They first make another member commissioner (Member Management → the member → "Make Commissioner (hand over the role)"), or ask us to (request-commissioner-handover). No link was sent.`,
      { league: check.blockingLeague },
    );
  }
  return sendConfirmLink(user, 'delete-account', { email: user.email, leaguesDeletedWithIt: check.leaguesDeletedWithIt }, ctx.thread, 'the account is deleted')
    .then((r) => (r.outcome === 'link_sent' && check.leaguesDeletedWithIt.length ? { ...r, extra: { leaguesDeletedWithIt: check.leaguesDeletedWithIt } } : r));
}

async function requestEmailChange(user: UserLookupRow, ctx: Context): Promise<Result> {
  const newEmail = normalizeEmail(str(ctx.body.newEmail));
  if (!newEmail) return refuse('bad_request', 'Pass "newEmail": the address they want to sign in with.', undefined, 400);
  if (!looksLikeEmail(newEmail)) return refuse('bad_request', `"${newEmail}" isn't a valid email address. Nothing was sent.`, undefined, 400);
  if (newEmail === normalizeEmail(user.email)) return refuse('same_email', 'That is already the address they sign in with. Nothing to change.');
  if (isAppAdmin({ email: user.email }) || isAppAdmin({ email: newEmail })) {
    return refuse('not_allowed', 'App admin addresses are never changed through support. Escalate to Clayton.');
  }
  const [taken] = await db()`select 1 from users where email = ${newEmail} and id <> ${user.id}`;
  if (taken) {
    return refuse('email_in_use', 'Another Golf Majors Pool account already signs in with that address, so it can\'t be moved onto this one. Nothing was sent. (They may have two accounts: they can sign in with the other one, or delete one.)');
  }
  return sendConfirmLink(user, 'change-email', { oldEmail: user.email, newEmail }, ctx.thread, `a 6-digit code goes to ${newEmail}, and the sign-in email changes once they enter it`);
}

async function requestCommissionerHandover(user: UserLookupRow, ctx: Context): Promise<Result> {
  const leagues = await membershipsOf(user.id);
  const wanted = str(ctx.body.league);
  let league: MembershipRow | null;
  if (wanted) {
    league = findLeague(leagues, wanted);
    if (!league) return leagueNotFound(wanted, leagues);
  } else {
    const running = leagues.filter((l) => l.role === 'commissioner' && l.members > 1);
    if (running.length > 1) {
      return refuse('choose', 'They run more than one league with other members. Ask which one, then call again with "league".', { options: running.map((l) => ({ league: l.name, leagueId: l.id })) });
    }
    league = running[0] ?? null;
    if (!league) return refuse('not_commissioner', "They aren't the commissioner of a league with other members, so there's nothing to hand over. Nothing was sent.");
  }
  if (league.role !== 'commissioner') {
    return refuse('not_commissioner', `They're a member of ${league.name}, not its commissioner. Only the commissioner can hand it over (or Clayton, if the commissioner is gone). Nothing was sent.`);
  }

  const target = str(ctx.body.newCommissioner);
  if (!target) return refuse('bad_request', 'Pass "newCommissioner": the new commissioner\'s sign-in email or their exact name in the league.', undefined, 400);
  const members = await db()<{ id: string; email: string; display_name: string }[]>`
    select u.id, u.email, u.display_name from league_members m join users u on u.id = m.user_id
    where m.league_id = ${league.id} and m.user_id <> ${user.id}
  `;
  const matches = target.includes('@')
    ? members.filter((m) => m.email === normalizeEmail(target))
    : members.filter((m) => sameName(m.display_name, target));
  if (matches.length > 1) {
    return refuse('choose', `More than one member of ${league.name} is called "${target}". Ask for the new commissioner's sign-in email and call again with it.`, { options: matches.map((m) => ({ name: m.display_name })) });
  }
  if (matches.length === 0) {
    const self = target.includes('@') ? normalizeEmail(target) === normalizeEmail(user.email) : sameName(user.display_name, target);
    if (self) return refuse('bad_request', `That's this account, which already runs ${league.name}. Ask who they want to hand it to.`, undefined, 400);
    return refuse('not_member', `No other member of ${league.name} matches "${target}". The new commissioner must already be in the league (they join with the code first). Nothing was sent.`, { members: members.length });
  }
  const next = matches[0];
  return sendConfirmLink(
    user,
    'hand-over',
    { leagueId: league.id, leagueName: league.name, newCommissionerId: next.id, newCommissionerName: next.display_name },
    ctx.thread,
    `${next.display_name} becomes the commissioner of ${league.name}`,
  );
}

async function requestApplyPass(user: UserLookupRow, ctx: Context): Promise<Result> {
  if (!purchasesConfigured()) {
    return { status: 503, outcome: 'purchases_not_configured', message: "In-app purchases aren't set up on this server, so nothing could be checked." };
  }
  const wantedPurchase = str(ctx.body.purchase);
  const unused = (await listUnusedPasses(user.id)).filter((p) => !wantedPurchase || p.id === wantedPurchase);
  if (unused.length === 0) {
    return refuse('no_unused_pass', wantedPurchase
      ? 'This account has no unused pass with that purchase id. Run check-purchases to see what it has. Nothing was sent.'
      : 'This account has no paid-but-unused pass, so there is nothing to apply. Nothing was sent.');
  }

  const leagues = await membershipsOf(user.id);
  const wantedLeague = str(ctx.body.league);
  let candidates: MembershipRow[];
  if (wantedLeague) {
    const league = findLeague(leagues, wantedLeague);
    if (!league) return leagueNotFound(wantedLeague, leagues);
    if (league.role !== 'commissioner') {
      return refuse('not_commissioner', `They're a member of ${league.name}, not its commissioner; only the commissioner's pass can be used on it. Nothing was sent.`);
    }
    candidates = [league];
  } else {
    candidates = leagues.filter((l) => l.role === 'commissioner' && l.plan !== 'founder');
    if (candidates.length === 0) {
      return refuse('not_commissioner', "They aren't the commissioner of a league that takes a pass. (Using a pass to create a new league is done in the app.) Nothing was sent.");
    }
  }

  // One purchase per product is enough: passes of the same product are interchangeable.
  const passes = [...new Map(unused.map((p) => [p.product_id, p])).values()];
  const fits: { league: MembershipRow; purchaseId: string; productId: string; use: 'renew' | 'upgrade' }[] = [];
  const reasons: { pass: string; league: string; reason: string }[] = [];
  for (const league of candidates) {
    for (const pass of passes) {
      const use = parsePassProduct(pass.product_id)?.kind === 'upgrade' ? 'upgrade' : 'renew';
      try {
        await checkPassAction(user.id, pass.product_id, { type: use, leagueId: league.id });
        fits.push({ league, purchaseId: pass.id, productId: pass.product_id, use });
      } catch (error) {
        reasons.push({ pass: passLabel(pass.product_id), league: league.name, reason: error instanceof Error ? error.message : 'Does not apply.' });
      }
    }
  }
  if (fits.length === 0) {
    return refuse('pass_does_not_fit', "Their unused pass doesn't apply to their league as things stand (see reasons). Nothing was sent.", { reasons });
  }
  if (fits.length > 1) {
    return refuse('choose', 'More than one pass/league combination works. Ask which league (and which pass) they mean, then call again with "league" (and "purchase").', {
      options: fits.map((f) => ({ league: f.league.name, leagueId: f.league.id, pass: passLabel(f.productId), purchase: f.purchaseId, use: f.use })),
    });
  }
  const fit = fits[0];
  return sendConfirmLink(
    user,
    'apply-pass',
    { productId: fit.productId, purchaseId: fit.purchaseId, passLabel: passLabelFor(fit.productId), leagueId: fit.league.id, leagueName: fit.league.name, use: fit.use },
    ctx.thread,
    `the ${passLabel(fit.productId).toLowerCase()} is used to ${fit.use} ${fit.league.name}`,
  ).then((r) => (r.outcome === 'link_sent' ? { ...r, extra: { league: fit.league.name, pass: passLabel(fit.productId), use: fit.use } } : r));
}

const RUNNERS: Record<SupportActionName, (user: UserLookupRow, ctx: Context) => Promise<Result>> = {
  'clear-lockout': clearLockout,
  'resend-verification': resendVerification,
  'send-password-reset': sendPasswordReset,
  'check-purchases': checkPurchases,
  'request-account-deletion': requestAccountDeletion,
  'request-email-change': requestEmailChange,
  'request-commissioner-handover': requestCommissionerHandover,
  'request-apply-pass': requestApplyPass,
};

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// The whole request: auth, find the account, limits, run, log, reply.
export async function handleSupportAction(request: Request, action: SupportActionName) {
  const { actor, denied } = await requireSupportRequest(request);
  if (denied) return denied;
  if (userDataBackend() !== 'postgres') {
    return json(503, { ok: false, action, outcome: 'unavailable', message: 'Support actions need the Postgres backend.' });
  }

  const body = (await request.json().catch(() => ({}))) as { ref?: unknown; email?: unknown; thread?: unknown } & RequestBody;
  const ref = typeof body.ref === 'string' ? body.ref : null;
  const email = typeof body.email === 'string' ? body.email : null;
  const thread = typeof body.thread === 'string' ? body.thread.slice(0, 100) : null;
  if (!ref && !email) {
    return json(400, { ok: false, action, outcome: 'bad_request', message: 'Pass "ref" (GMP-XXXXXX) or "email" (the sign-in email) in the JSON body.' });
  }

  try {
    await ensureSchema();
    const sql = db();
    const [{ n: lastHour }] = await sql<{ n: number }[]>`
      select count(*)::int as n from support_actions where created_at > now() - interval '1 hour'
    `;
    if (lastHour >= MAX_ACTIONS_PER_HOUR) {
      return json(429, { ok: false, action, outcome: 'rate_limited', message: 'Too many support actions in the last hour. Escalate instead.' });
    }

    const user = await findSupportUser({ ref, email });
    if (!user) {
      // Logged without the address asked about: no personal data for accounts that don't exist.
      await logAction({ action, userId: null, actor, thread, outcome: 'not_found' });
      return json(404, { ok: false, action, outcome: 'not_found', message: 'No account found for that ref or email. Nothing was done.' });
    }

    const [{ n: today }] = await sql<{ n: number }[]>`
      select count(*)::int as n from support_actions
      where user_id = ${user.id} and action = ${action} and created_at > now() - interval '24 hours'
        and outcome in ${sql(SUPPORT_ACTIONS[action].counts as readonly string[] as string[])}
    `;
    if (today >= SUPPORT_ACTIONS[action].perDay) {
      await logAction({ action, userId: user.id, actor, thread, outcome: 'rate_limited' });
      return json(429, {
        ok: false,
        action,
        outcome: 'rate_limited',
        message: `This was already done ${today} time(s) for this account in the last 24 hours, the most allowed. Not done again: escalate to Clayton.`,
      });
    }

    const result = await RUNNERS[action](user, { body, thread });
    await logAction({ action, userId: user.id, actor, thread, outcome: result.outcome, detail: result.extra ? JSON.stringify(result.extra).slice(0, 2000) : undefined });
    return json(result.status, { ok: result.status < 400, action, outcome: result.outcome, message: result.message, ...result.extra });
  } catch (error) {
    console.error(`Support action ${action} failed`, error);
    return json(500, { ok: false, action, outcome: 'error', message: error instanceof Error ? error.message : 'The action failed.' });
  }
}
