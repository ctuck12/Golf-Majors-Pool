import { formatMoney } from './venmo';
import { ordinal, type PayoutPlan, type PayoutRule } from './payout-plan';

// The text a commissioner copies and sends to their pool the week of a tournament. Lines for an
// entry fee, Venmo or payouts are left out when the league hasn't set them.

export const PUBLIC_SITE = 'https://golfmajorspool.com';

// The store pages, once the app is live there. App Store: https://apps.apple.com/app/id<Apple ID>
// (the number under App Store Connect → the app → App Information). Google Play:
// https://play.google.com/store/apps/details?id=<package> (no Android app yet). Until a link is
// filled in, that phone gets the website, which works the same in a browser.
export const APP_STORE_URL: string | null = null;
export const GOOGLE_PLAY_URL: string | null = null;

// The link in the text: the right store for the phone (see app/download/route.ts).
export const DOWNLOAD_LINK = `${PUBLIC_SITE}/download`;

// How each event is named in the message.
export const MESSAGE_TOURNAMENT_NAMES: Record<string, string> = {
  players: 'The Players',
  masters: 'The Masters',
  pga: 'PGA Championship',
  'us-open': 'US Open',
  open: 'The Open',
};

export type PoolMessageInput = {
  tournamentName: string; // e.g. "The Masters Tournament"
  leagueName: string;
  // When picks lock (UTC ISO), shown in the commissioner's own time zone.
  lockAtIso?: string;
  timeZone?: string;
  entryFee?: number | null;
  venmoHandle?: string | null;
  // How the pot is split (preferred), else the amounts typed in for this tournament.
  payoutPlan?: PayoutPlan | null;
  payouts?: { first: number; second: number; third: number } | null;
  // What comes off the top of the pot to pay the commissioner back for the season pass.
  passShare?: number | null;
  // How to pay when the commissioner has no Venmo, and who they are.
  paymentNote?: string | null;
  commissionerName?: string | null;
  joinCode?: string | null;
  rosterSize: number;
  salaryCap: number;
};

export function formatLockTime(iso: string, timeZone?: string) {
  const d = new Date(iso);
  const opts = timeZone ? { timeZone } : {};
  const day = d.toLocaleDateString('en-US', { ...opts, weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { ...opts, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  return `${day}, ${time}`;
}

const pct = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}%`;

// One place's share, short ("70%", "the rest", "$60").
function share(rule: PayoutRule, fee: number) {
  if (rule.mode === 'rest') return 'the rest';
  if (rule.mode === 'fixed') return formatMoney(rule.value);
  if (rule.mode === 'fee') return fee > 0 ? formatMoney(rule.value * fee) : `${rule.value}× entry`;
  return pct(rule.value);
}

// Who gets paid, on one line. The plan (preferred) is described, since its amounts grow with
// entries; otherwise the amounts typed in for this tournament.
function payoutLine(input: PoolMessageInput): string | null {
  const plan = input.payoutPlan;
  const off = input.passShare && input.passShare > 0 ? ` (after ${formatMoney(input.passShare)} for the season pass)` : '';
  if (plan && plan.places.length) {
    if (plan.places.length === 1) return `🏆 Winner takes all${off}`;
    return `🏆 ${plan.places.map((rule, i) => `${ordinal(i + 1)} ${share(rule, input.entryFee ?? 0)}`).join(' · ')}${off}`;
  }
  const p = input.payouts;
  if (!p) return null;
  const paid = [p.first, p.second, p.third].map((amount, i) => ({ place: ordinal(i + 1), amount })).filter((x) => x.amount > 0);
  return paid.length ? `🏆 ${paid.map((x) => `${x.place} ${formatMoney(x.amount)}`).join(' · ')}` : null;
}

// A short message laid out for a phone screen: each line comes from the league's settings and is
// left out when not set, with blank lines between the groups.
export function buildPoolMessage(input: PoolMessageInput) {
  const lines: string[] = [];
  lines.push('⛳ Golf Majors Pool');
  lines.push(`${input.tournamentName} picks are open!`);
  lines.push('');
  lines.push(`Pick ${input.rosterSize} golfers under ${formatMoney(input.salaryCap)}`);
  if (input.lockAtIso) lines.push(`🔒 Locks ${formatLockTime(input.lockAtIso, input.timeZone)}`);
  lines.push('');
  if (input.entryFee && input.entryFee > 0) {
    const fee = `${formatMoney(input.entryFee)} entry fee`;
    if (input.venmoHandle) lines.push(`💵 ${fee}: Venmo opens when you submit your roster`);
    else if (input.paymentNote?.trim()) lines.push(`💵 ${fee}: ${input.paymentNote.trim().replace(/\.$/, '')}`);
    else lines.push(`💵 ${fee}: pay ${input.commissionerName ?? 'your commissioner'}`);
    lines.push('');
  }
  const payouts = payoutLine(input);
  if (payouts) lines.push(payouts, '');
  lines.push(`📲 ${DOWNLOAD_LINK}`);
  if (input.joinCode) {
    lines.push('', 'New? Create an account & join league', `League Code: ${input.joinCode}`, `League Name: ${input.leagueName}`);
  }
  lines.push('');
  lines.push('Good luck!');
  return lines.join('\n');
}

// "Last call": a short nudge for members who still haven't made their picks, before picks lock.
export function buildLastCallMessage(input: Pick<PoolMessageInput, 'tournamentName' | 'leagueName' | 'lockAtIso' | 'timeZone' | 'joinCode'>) {
  const lines: string[] = [];
  lines.push('⛳ Golf Majors Pool');
  lines.push(`⏰ Last call for ${input.tournamentName} picks!`);
  lines.push('');
  if (input.lockAtIso) lines.push(`🔒 Locks ${formatLockTime(input.lockAtIso, input.timeZone)}`);
  lines.push(`You haven't made your picks yet. Get them in before the deadline!`);
  lines.push('');
  lines.push(`📲 ${DOWNLOAD_LINK}`);
  if (input.joinCode) {
    lines.push('', 'New? Create an account & join league', `League Code: ${input.joinCode}`, `League Name: ${input.leagueName}`);
  }
  return lines.join('\n');
}

// A text to one member: their username (the email they sign in with) on its own line, with a blank
// line above and below, between the download link and "New? Create an account…".
export function withUserLine(message: string, username: string | null | undefined) {
  if (!username) return message;
  const lines = message.split('\n');
  const at = lines.findIndex((line) => line.startsWith('📲 '));
  if (at === -1) return message;
  const after = lines.slice(at + 1);
  if (after[0] === '') after.shift();
  return [...lines.slice(0, at + 1), '', `User: ${username}`, '', ...after].join('\n');
}
