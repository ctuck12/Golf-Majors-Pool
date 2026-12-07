import { createHash, randomBytes, randomInt } from 'node:crypto';
import { db, ensureSchema } from './db';
import { appBaseUrl, isEmailConfigured, sendNoticeEmail, type NoticeEmailInput } from './email';
import { currentSeason, parsePassProduct, tierInfo, type PassAction } from './league-passes';
import { adminSetCommissioner, changeSignInEmail, deleteOwnAccount, isAppAdmin, redeemPass } from './pool-store';
import { sendPushToUsers } from './push';

// Confirm links for support actions that change something (see app/lib/support-actions.ts).
//
// The support agent can't tell a real customer from someone using their address, so these actions
// never change anything themselves. They email a single-use link to the account's OWN sign-in email;
// the change happens only when the owner opens it (/support/confirm, app/support/confirm/route.ts)
// and presses Confirm. Opening the link (GET) only shows what will happen: mail scanners open links
// on their own. Links last 24 hours, only a hash of the token is stored, and a newer request of the
// same kind replaces the older link.

export type ConfirmKind = 'delete-account' | 'change-email' | 'hand-over' | 'apply-pass';

export type ConfirmPayload = {
  'delete-account': { email: string; leaguesDeletedWithIt: string[] };
  'change-email': {
    oldEmail: string;
    newEmail: string;
    // Set once the owner asks for the code to be sent to the new address.
    codeHash?: string;
    codeSentAt?: string;
    codeExpiresAt?: string;
    codeSends?: number;
    attempts?: number;
  };
  'hand-over': { leagueId: string; leagueName: string; newCommissionerId: string; newCommissionerName: string };
  'apply-pass': { productId: string; purchaseId: string; passLabel: string; leagueId: string; leagueName: string; use: 'renew' | 'upgrade' };
};

// The support action that makes each kind of link (for the support_actions log).
const ACTION_FOR: Record<ConfirmKind, string> = {
  'delete-account': 'request-account-deletion',
  'change-email': 'request-email-change',
  'hand-over': 'request-commissioner-handover',
  'apply-pass': 'request-apply-pass',
};

const LINK_HOURS = 24;
const CODE_MINUTES = 30;
const CODE_RESEND_SECONDS = 60;
const CODE_MAX_SENDS = 5;
const CODE_MAX_ATTEMPTS = 5;

type ConfirmRow = {
  id: string;
  user_id: string;
  action: ConfirmKind;
  payload: Record<string, unknown>;
  thread: string | null;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
  result: string | null;
  email: string;
  display_name: string;
};

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const hashCode = (id: string, code: string) => createHash('sha256').update(`${id}:${code}`).digest('hex');
const firstName = (name: string) => name.split(' ')[0] || name;

export function confirmLink(token: string) {
  return `${appBaseUrl()}/support/confirm?token=${encodeURIComponent(token)}`;
}

// A valid-looking address (the sign-up form only asks for an @; this is a bit stricter).
export function looksLikeEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Records a new link (replacing any unused one of the same kind for this account) and returns its
// token. The token itself is never stored.
export async function createConfirmation<K extends ConfirmKind>(input: { userId: string; kind: K; payload: ConfirmPayload[K]; thread: string | null }) {
  await ensureSchema();
  const token = randomBytes(32).toString('hex');
  const id = await db().begin(async (sql) => {
    await sql`
      update support_confirmations set used_at = now(), result = 'replaced'
      where user_id = ${input.userId} and action = ${input.kind} and used_at is null
    `;
    const [row] = await sql<{ id: string }[]>`
      insert into support_confirmations (token_hash, user_id, action, payload, thread, expires_at)
      values (${hashToken(token)}, ${input.userId}, ${input.kind}, ${sql.json(input.payload)}, ${input.thread},
        now() + make_interval(hours => ${LINK_HOURS}))
      returning id
    `;
    return row.id;
  });
  return { id, token };
}

// Takes back a link whose email couldn't be sent.
export async function cancelConfirmation(id: string) {
  await db()`update support_confirmations set used_at = now(), result = 'not_sent' where id = ${id}`;
}

// ── What each link does, in plain words ──────────────────────────────────────

function passUseText(p: ConfirmPayload['apply-pass']) {
  const product = parsePassProduct(p.productId);
  const size = product ? (product.kind === 'season' ? product.tier : product.to) : null;
  return p.use === 'renew'
    ? `${p.leagueName} will be paid for the ${currentSeason()} season${size ? `, for up to ${size} members` : ''}.`
    : `${p.leagueName} will be able to have up to ${size ?? 'more'} members this season.`;
}

function describe(kind: ConfirmKind, payload: Record<string, unknown>, user: { email: string; display_name: string }) {
  switch (kind) {
    case 'delete-account': {
      const p = payload as ConfirmPayload['delete-account'];
      return {
        title: 'Delete your account?',
        lines: [
          `This permanently deletes the Golf Majors Pool account that signs in with ${user.email}, with its picks and history in every league.`,
          ...(p.leaguesDeletedWithIt.length
            ? [`${p.leaguesDeletedWithIt.join(', ')} ${p.leaguesDeletedWithIt.length === 1 ? 'has' : 'have'} no other members, so ${p.leaguesDeletedWithIt.length === 1 ? 'it is' : 'they are'} deleted too.`]
            : []),
          "This can't be undone.",
        ],
        button: 'Delete my account',
        danger: true,
      };
    }
    case 'change-email': {
      const p = payload as ConfirmPayload['change-email'];
      return {
        title: 'Change your sign-in email?',
        lines: [
          `You'll sign in to Golf Majors Pool with ${p.newEmail} instead of ${p.oldEmail}.`,
          `First we'll email a 6-digit code to ${p.newEmail} to make sure it reaches you. Nothing changes until you enter it here.`,
        ],
        button: 'Email me the code',
        danger: false,
      };
    }
    case 'hand-over': {
      const p = payload as ConfirmPayload['hand-over'];
      return {
        title: `Make ${p.newCommissionerName} the commissioner?`,
        lines: [
          `${p.newCommissionerName} will run ${p.leagueName}: members, entry fees, payouts and the league's settings. A league has one commissioner, so you'll stay in ${p.leagueName} as a member.`,
          `Only ${firstName(p.newCommissionerName)} can hand the role back.`,
        ],
        button: `Make ${firstName(p.newCommissionerName)} commissioner`,
        danger: false,
      };
    }
    case 'apply-pass': {
      const p = payload as ConfirmPayload['apply-pass'];
      return {
        title: `Use your pass on ${p.leagueName}?`,
        lines: [
          `Your ${p.passLabel} will be used for ${p.leagueName}. ${passUseText(p)}`,
          'A pass can be used once, so it will no longer show as unused.',
        ],
        button: 'Use the pass',
        danger: false,
      };
    }
  }
}

// The email with the link, sent to the account's own sign-in address.
export function confirmEmail(kind: ConfirmKind, payload: Record<string, unknown>, user: { email: string; display_name: string }, token: string): NoticeEmailInput {
  const what = describe(kind, payload, user);
  const asked: Record<ConfirmKind, { subject: string; ask: string }> = {
    'delete-account': { subject: 'Confirm deleting your Golf Majors Pool account', ask: 'You asked us to delete your Golf Majors Pool account.' },
    'change-email': { subject: 'Confirm changing your Golf Majors Pool sign-in email', ask: 'You asked us to change the email you sign in to Golf Majors Pool with.' },
    'hand-over': { subject: 'Confirm handing over your league', ask: 'You asked us to hand over the commissioner role in your league.' },
    'apply-pass': { subject: 'Confirm using your season pass', ask: 'You asked us to use your unused season pass on your league.' },
  };
  return {
    to: user.email,
    subject: asked[kind].subject,
    preview: 'Nothing changes until you open the link and confirm.',
    heading: what.title,
    displayName: user.display_name,
    lines: [asked[kind].ask, ...what.lines, 'Nothing has changed yet. To go ahead, open the link and press the button on the page.'],
    button: { label: 'Review and confirm', link: confirmLink(token) },
    footer: `The link works once and expires in ${LINK_HOURS} hours. If you didn't ask for this, ignore this email and nothing will change.`,
  };
}

// ── The confirm page's states ────────────────────────────────────────────────

export type ConfirmPage =
  | { state: 'invalid'; title: string; lines: string[] }
  | { state: 'ask'; title: string; lines: string[]; button: string; danger: boolean; token: string; step: string; note?: string }
  | { state: 'code'; title: string; lines: string[]; token: string; error?: string }
  | { state: 'done'; title: string; lines: string[] }
  | { state: 'failed'; title: string; lines: string[] };

async function loadByToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  await ensureSchema();
  const [row] = await db()<ConfirmRow[]>`
    select c.id, c.user_id, c.action, c.payload, c.thread, c.created_at, c.expires_at, c.used_at, c.result,
      u.email, u.display_name
    from support_confirmations c join users u on u.id = c.user_id
    where c.token_hash = ${hashToken(token)}
  `;
  return row ?? null;
}

function unusable(row: ConfirmRow | null): ConfirmPage | null {
  if (!row) {
    return {
      state: 'invalid',
      title: "This link isn't valid",
      lines: ["It may be incomplete, or it was already used and the account no longer exists. If you still need help, reply to our email."],
    };
  }
  if (row.used_at) {
    if (row.result === 'replaced' || row.result === 'not_sent') {
      return { state: 'invalid', title: 'This link was replaced', lines: ['A newer link was sent for the same request, so this one no longer works. Use the link in the most recent email from us.'] };
    }
    return { state: 'invalid', title: 'This link was already used', lines: [`It was confirmed on ${row.used_at.toUTCString()}. There's nothing more to do.`, ...(row.result ? [row.result] : [])] };
  }
  if (row.expires_at.getTime() <= Date.now()) {
    return { state: 'invalid', title: 'This link has expired', lines: [`Links work for ${LINK_HOURS} hours. Nothing was changed. Reply to our email if you'd still like to go ahead and we'll send a new one.`] };
  }
  return null;
}

function codeStep(row: ConfirmRow, token: string, error?: string): ConfirmPage {
  const p = row.payload as ConfirmPayload['change-email'];
  return {
    state: 'code',
    title: 'Enter the code',
    lines: [`We emailed a 6-digit code to ${p.newEmail}. Enter it here to finish changing your sign-in email. It's good for ${CODE_MINUTES} minutes.`],
    token,
    error,
  };
}

// GET: what the link will do. Never changes anything.
export async function viewConfirmation(token: string): Promise<ConfirmPage> {
  const row = await loadByToken(token);
  const blocked = unusable(row);
  if (blocked || !row) return blocked!;
  const p = row.payload as ConfirmPayload['change-email'];
  if (row.action === 'change-email' && p.codeHash) return codeStep(row, token);
  const what = describe(row.action, row.payload, row);
  return { state: 'ask', ...what, token, step: 'confirm' };
}

// Marks the link used, if nobody beat us to it. Returns false when it was already used or expired.
async function claim(id: string) {
  const [row] = await db()`
    update support_confirmations set used_at = now()
    where id = ${id} and used_at is null and expires_at > now()
    returning id
  `;
  return Boolean(row);
}

// Someone used (or a newer request replaced) the link between loading it and pressing the button.
async function gone(row: ConfirmRow): Promise<ConfirmPage> {
  const [now] = await db()<{ used_at: Date | null; result: string | null; expires_at: Date }[]>`
    select used_at, result, expires_at from support_confirmations where id = ${row.id}
  `;
  return unusable(now ? { ...row, ...now } : null) ?? unusable(null)!;
}

async function release(id: string) {
  await db()`update support_confirmations set used_at = null where id = ${id} and result is null`;
}

async function finish(row: ConfirmRow, result: string, userGone = false) {
  const sql = db();
  if (!userGone) await sql`update support_confirmations set result = ${result} where id = ${row.id}`;
  await sql`
    insert into support_actions (action, user_id, actor, thread, outcome, detail)
    values (${ACTION_FOR[row.action]}, ${userGone ? null : row.user_id}, 'account-owner', ${row.thread}, 'confirmed', ${result.slice(0, 2000)})
  `;
}

const failed = (lines: string[]): ConfirmPage => ({ state: 'failed', title: "That didn't go through", lines: [...lines, 'Nothing was changed. You can try again with the same link while it is still valid.'] });

// Sends (or re-sends) the 6-digit code to the new address for an email change.
async function sendNewEmailCode(row: ConfirmRow, token: string): Promise<ConfirmPage> {
  const p = row.payload as ConfirmPayload['change-email'];
  const sql = db();
  const [taken] = await sql`select 1 from users where email = ${p.newEmail} and id <> ${row.user_id}`;
  if (taken || isAppAdmin({ email: p.newEmail })) {
    return { state: 'failed', title: "We can't use that address", lines: [`${p.newEmail} already belongs to another Golf Majors Pool account, so your sign-in email wasn't changed. Reply to our email if you need help.`] };
  }
  if (p.codeSentAt && Date.now() - Date.parse(p.codeSentAt) < CODE_RESEND_SECONDS * 1000) {
    return codeStep(row, token, 'A code was just sent. Wait a minute before asking for another.');
  }
  if ((p.codeSends ?? 0) >= CODE_MAX_SENDS) {
    return codeStep(row, token, "We've sent the most codes we can for this link. Reply to our email for a new one.");
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const update = {
    codeHash: hashCode(row.id, code),
    codeSentAt: new Date().toISOString(),
    codeExpiresAt: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
    codeSends: (p.codeSends ?? 0) + 1,
    attempts: 0,
  };
  await sql`update support_confirmations set payload = payload || ${sql.json(update)} where id = ${row.id} and used_at is null`;
  if (isEmailConfigured()) {
    try {
      await sendNoticeEmail({
        to: p.newEmail,
        subject: `${code} is your Golf Majors Pool code`,
        preview: 'Enter it on the page you just opened to finish changing your email.',
        heading: 'Confirm your new email',
        displayName: row.display_name,
        lines: [`Enter this code on the Golf Majors Pool page you just opened to make ${p.newEmail} your sign-in email.`],
        code,
        footer: `It expires in ${CODE_MINUTES} minutes. If you didn't ask for this, you can ignore this email.`,
      });
    } catch (error) {
      console.error('Support confirm: new-email code failed', error);
      return codeStep(row, token, "We couldn't send the code right now. Wait a minute and tap \"Send a new code\".");
    }
  }
  return codeStep({ ...row, payload: { ...row.payload, ...update } }, token);
}

async function finishEmailChange(row: ConfirmRow, token: string, codeInput: string): Promise<ConfirmPage> {
  const p = row.payload as ConfirmPayload['change-email'];
  const sql = db();
  if (!p.codeHash || !p.codeExpiresAt) return viewConfirmation(token);
  if (Date.parse(p.codeExpiresAt) <= Date.now()) return codeStep(row, token, 'That code has expired. Tap "Send a new code" for a new one.');
  if ((p.attempts ?? 0) >= CODE_MAX_ATTEMPTS) return codeStep(row, token, 'Too many tries. Tap "Send a new code" for a new one.');
  const code = codeInput.replace(/\D/g, '');
  if (code.length !== 6 || hashCode(row.id, code) !== p.codeHash) {
    await sql`update support_confirmations set payload = payload || ${sql.json({ attempts: (p.attempts ?? 0) + 1 })} where id = ${row.id}`;
    return codeStep(row, token, "That code isn't right. Check the email and try again.");
  }
  if (!(await claim(row.id))) return gone(row);
  let changed: { oldEmail: string; newEmail: string };
  try {
    changed = await changeSignInEmail(row.user_id, p.newEmail);
  } catch (error) {
    await release(row.id);
    return failed([error instanceof Error ? error.message : 'Your sign-in email could not be changed.']);
  }
  await finish(row, `Sign-in email changed from ${changed.oldEmail} to ${changed.newEmail}.`);
  if (isEmailConfigured()) {
    await sendNoticeEmail({
      to: changed.oldEmail,
      subject: 'Your Golf Majors Pool sign-in email was changed',
      preview: `You now sign in with ${changed.newEmail}.`,
      heading: 'Your sign-in email changed',
      displayName: row.display_name,
      lines: [
        `The Golf Majors Pool account that signed in with this address now signs in with ${changed.newEmail}. It was confirmed from a link we sent here and a code sent to the new address.`,
        "If you didn't do this, reply to this email right away and we'll help.",
      ],
      footer: "You're getting this because this address was the account's sign-in email.",
    }).catch((error) => console.error('Support confirm: email-changed notice failed', error));
  }
  return {
    state: 'done',
    title: 'Your sign-in email is changed',
    lines: [`You now sign in with ${changed.newEmail}. Your password is the same. You've been signed out on your devices, so sign in again with the new address.`],
  };
}

async function performHandOver(row: ConfirmRow): Promise<ConfirmPage> {
  const p = row.payload as ConfirmPayload['hand-over'];
  const sql = db();
  const [mine] = await sql<{ role: string }[]>`select role from league_members where league_id = ${p.leagueId} and user_id = ${row.user_id}`;
  if (mine?.role !== 'commissioner') {
    return { state: 'failed', title: "That didn't go through", lines: [`You're no longer the commissioner of ${p.leagueName}, so there was nothing to hand over. Nothing was changed.`] };
  }
  if (!(await claim(row.id))) return gone(row);
  try {
    await adminSetCommissioner(p.leagueId, p.newCommissionerId);
  } catch (error) {
    await release(row.id);
    return failed([error instanceof Error ? error.message : 'The commissioner role could not be handed over.']);
  }
  await finish(row, `${p.newCommissionerName} is now the commissioner of ${p.leagueName}.`);
  const [target] = await sql<{ email: string; display_name: string }[]>`select email, display_name from users where id = ${p.newCommissionerId}`;
  if (target && isEmailConfigured()) {
    await sendNoticeEmail({
      to: target.email,
      subject: `You're now the commissioner of ${p.leagueName}`,
      preview: `${row.display_name} handed ${p.leagueName} over to you.`,
      heading: `You're the commissioner of ${p.leagueName}`,
      displayName: target.display_name,
      lines: [
        `${row.display_name} handed the commissioner role for ${p.leagueName} to you. You now run the league: members, entry fees, payouts and its settings, all from the Commish tab.`,
        'The Commissioner Guide at the top of the Commish tab walks you through it.',
      ],
      button: { label: 'Open the Commissioner Hub', link: `${appBaseUrl()}/?tab=commissioner` },
      footer: `You're getting this because you're a member of ${p.leagueName}.`,
    }).catch((error) => console.error('Support confirm: new commissioner email failed', error));
  }
  await sendPushToUsers([p.newCommissionerId], {
    title: `You're the commissioner of ${p.leagueName}`,
    body: `${row.display_name} handed the league over to you.`,
    data: { tab: 'Commissioner Hub' },
  }).catch(() => 0);
  return {
    state: 'done',
    title: `${firstName(p.newCommissionerName)} is now the commissioner`,
    lines: [`${p.newCommissionerName} runs ${p.leagueName} now, and we've let them know. You're still in the league as a member.`],
  };
}

async function performApplyPass(row: ConfirmRow): Promise<ConfirmPage> {
  const p = row.payload as ConfirmPayload['apply-pass'];
  if (!(await claim(row.id))) return gone(row);
  const action: PassAction = p.use === 'renew' ? { type: 'renew', leagueId: p.leagueId } : { type: 'upgrade', leagueId: p.leagueId };
  try {
    await redeemPass(row.user_id, p.productId, action);
  } catch (error) {
    await release(row.id);
    return failed([error instanceof Error ? error.message : 'The pass could not be used.']);
  }
  await finish(row, `Used the ${p.passLabel} (purchase ${p.purchaseId}) to ${p.use} ${p.leagueName}.`);
  return { state: 'done', title: 'Your pass is applied', lines: [passUseText(p), 'Open the app to see it. If it was already open, close it and reopen it.'] };
}

async function performDelete(row: ConfirmRow): Promise<ConfirmPage> {
  if (!(await claim(row.id))) return gone(row);
  try {
    await deleteOwnAccount(row.user_id);
  } catch (error) {
    await release(row.id);
    return failed([error instanceof Error ? error.message : 'The account could not be deleted.']);
  }
  await finish(row, 'Account deleted.', true);
  return {
    state: 'done',
    title: 'Your account is deleted',
    lines: ['Your Golf Majors Pool account and its picks are gone. If the app is still signed in on a device, it will sign out the next time it opens.', 'Thanks for playing.'],
  };
}

// POST: the button was pressed. `step` is "confirm" (do it; for an email change, send the code),
// "resend" (email change: a new code) or "code" (email change: check the code and finish).
export async function submitConfirmation(token: string, step: string, code: string): Promise<ConfirmPage> {
  const row = await loadByToken(token);
  const blocked = unusable(row);
  if (blocked || !row) return blocked!;
  switch (row.action) {
    case 'delete-account':
      return performDelete(row);
    case 'hand-over':
      return performHandOver(row);
    case 'apply-pass':
      return performApplyPass(row);
    case 'change-email':
      if (step === 'code') return finishEmailChange(row, token, code);
      if (step === 'resend' || !(row.payload as ConfirmPayload['change-email']).codeHash) return sendNewEmailCode(row, token);
      return codeStep(row, token);
  }
}

export function passLabelFor(productId: string) {
  const product = parsePassProduct(productId);
  if (!product) return productId;
  return product.kind === 'season'
    ? `season pass (${tierInfo(product.tier).label.toLowerCase()})`
    : `upgrade from ${product.from} to ${product.to} members`;
}
