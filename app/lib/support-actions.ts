import { db, ensureSchema } from './db';
import { requireSupportRequest } from './admin-auth';
import { isEmailConfigured, sendPasswordResetEmail, sendVerificationCodeEmail } from './email';
import { parsePassProduct, tierInfo } from './league-passes';
import { LOGIN_MAX_PER_EMAIL, loginFailEmailKey } from './login-limits';
import {
  clearPasswordResetThrottle,
  createEmailVerificationCode,
  createPasswordResetToken,
  listUnusedPasses,
  userDataBackend,
} from './pool-store';
import redis from './redis';
import { purchasesConfigured } from './revenuecat';
import { findSupportUser, type UserLookupRow } from './support-ref';

// Safe self-serve fixes for the support agent: POST /api/admin/support/actions/<name> with
// { ref?: "GMP-XXXXXX", email?: "<sign-in email>", thread?: "<Gmail thread id>" }.
//
// Anyone can email support claiming to be anyone, so every action here must be safe even when
// the sender is an impostor: it only ever sends something to the account's OWN sign-in email,
// lifts a short pause the person could wait out anyway, or reads state. Nothing here changes who
// owns or controls anything, or moves money or value. (See docs/support/AGENT.md.)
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

const RUNNERS: Record<SupportActionName, (user: UserLookupRow) => Promise<Result>> = {
  'clear-lockout': clearLockout,
  'resend-verification': resendVerification,
  'send-password-reset': sendPasswordReset,
  'check-purchases': checkPurchases,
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

  const body = (await request.json().catch(() => ({}))) as { ref?: unknown; email?: unknown; thread?: unknown };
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

    const result = await RUNNERS[action](user);
    await logAction({ action, userId: user.id, actor, thread, outcome: result.outcome, detail: result.extra ? JSON.stringify(result.extra).slice(0, 2000) : undefined });
    return json(result.status, { ok: result.status < 400, action, outcome: result.outcome, message: result.message, ...result.extra });
  } catch (error) {
    console.error(`Support action ${action} failed`, error);
    return json(500, { ok: false, action, outcome: 'error', message: error instanceof Error ? error.message : 'The action failed.' });
  }
}
