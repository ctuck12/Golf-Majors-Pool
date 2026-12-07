// A league's payout plan: how the pot is split between 1st, 2nd and 3rd, set once by the
// commissioner and applied to every tournament. The pot is the entry fee times the number of
// entries, so the amounts update on their own as picks come in.
//
// Each paid place is one of:
//   fixed  a dollar amount ($60)
//   fee    a multiple of the entry fee (2 = "doubles their money")
//   percent a share of what's left after the fixed amounts (67.5)
//   rest   whatever is left after everything else
// Percentages and "rest" are rounded to the plan's roundTo ($1, $5 or $10).

export type PayoutMode = 'percent' | 'fixed' | 'fee' | 'rest';
export type PayoutRule = { mode: PayoutMode; value: number };
export type PayoutPlan = {
  // 1st place first; one to three places.
  places: PayoutRule[];
  roundTo: 1 | 5 | 10;
};

export type PlaceAmounts = { first: number; second: number; third: number };

export const PAYOUT_MODES: PayoutMode[] = ['percent', 'fixed', 'fee', 'rest'];
const ROUND_TO = [1, 5, 10] as const;

// Checks a plan someone sent in. Returns it cleaned up, or throws with a message to show.
export function parsePayoutPlan(input: unknown): PayoutPlan {
  const raw = input as { places?: unknown; roundTo?: unknown } | null;
  if (!raw || !Array.isArray(raw.places) || raw.places.length < 1 || raw.places.length > 3) {
    throw new Error('Choose how many places get paid (1 to 3).');
  }
  const places = raw.places.map((place, index) => {
    const rule = place as { mode?: unknown; value?: unknown };
    if (!PAYOUT_MODES.includes(rule?.mode as PayoutMode)) throw new Error(`Choose how ${ordinal(index + 1)} place is paid.`);
    const mode = rule.mode as PayoutMode;
    const value = mode === 'rest' ? 0 : Number(rule.value);
    if (!Number.isFinite(value) || value < 0) throw new Error(`Enter an amount for ${ordinal(index + 1)} place.`);
    if (mode !== 'rest' && value === 0) throw new Error(`Enter an amount for ${ordinal(index + 1)} place.`);
    return { mode, value };
  });
  const roundTo = ROUND_TO.includes(Number(raw.roundTo) as 1 | 5 | 10) ? (Number(raw.roundTo) as 1 | 5 | 10) : 5;
  const plan = { places, roundTo };
  const problem = planProblem(plan);
  if (problem) throw new Error(problem);
  return plan;
}

// What's wrong with a plan, in words, or null when it's good to save.
export function planProblem(plan: PayoutPlan): string | null {
  const rest = plan.places.filter((p) => p.mode === 'rest').length;
  if (rest > 1) return 'Only one place can get "the rest".';
  const percent = plan.places.filter((p) => p.mode === 'percent').reduce((sum, p) => sum + p.value, 0);
  if (percent > 100) return `The percentages add up to ${trim(percent)}%. They can't be more than 100%.`;
  if (rest === 1 && percent >= 100) return 'The percentages already use up the pot, so nothing is left for "the rest".';
  if (rest === 0 && percent > 0 && Math.abs(percent - 100) > 0.001) {
    return `The percentages add up to ${trim(percent)}%. Make them 100%, or set one place to "the rest".`;
  }
  return null;
}

// The amounts for a pot. Fixed and entry-fee amounts come off the top (1st place first if the pot
// is too small for them all); percentages split what's left; "the rest" gets the remainder. Then
// the amounts are put in order, so 1st is always paid the most (a small pot pays 1st first), and
// money for a place there weren't enough entries to fill goes to 1st.
export function computePayouts(plan: PayoutPlan, pot: number, entryFee: number): PlaceAmounts {
  const amounts = [0, 0, 0];
  let left = Math.max(0, pot);
  plan.places.forEach((rule, i) => {
    if (rule.mode !== 'fixed' && rule.mode !== 'fee') return;
    const want = rule.mode === 'fixed' ? rule.value : rule.value * entryFee;
    amounts[i] = Math.min(want, left);
    left -= amounts[i];
  });
  const remaining = left;
  const round = (x: number) => Math.round(x / plan.roundTo) * plan.roundTo;
  plan.places.forEach((rule, i) => {
    if (rule.mode !== 'percent') return;
    amounts[i] = Math.min(round((remaining * rule.value) / 100), left);
    left -= amounts[i];
  });
  const restIndex = plan.places.findIndex((rule) => rule.mode === 'rest');
  if (restIndex >= 0) {
    amounts[restIndex] = left;
  } else {
    // Percentages that add up to 100% should pay out the whole pot: the top-paid percentage place
    // takes the few dollars rounding leaves over (or gives back).
    const percentPlaces = plan.places.map((rule, i) => ({ rule, i })).filter(({ rule }) => rule.mode === 'percent');
    const total = percentPlaces.reduce((sum, { rule }) => sum + rule.value, 0);
    if (percentPlaces.length && Math.abs(total - 100) < 0.001) {
      const top = percentPlaces.reduce((best, cur) => (cur.rule.value > best.rule.value ? cur : best));
      amounts[top.i] += left;
    }
  }
  const money = (x: number) => Math.max(0, Math.round(x * 100) / 100);
  // A better place never gets less than a worse one. A small pot can leave a fixed or "× entry fee"
  // place (like 3rd doubling their money) with more than 1st or 2nd, so the amounts move up the
  // places: biggest to 1st.
  const sorted = amounts.map(money).sort((x, y) => y - x);
  // With fewer entries than paid places (2 players, top 3 paid), the places nobody can finish in go
  // to 1st. The entry count comes from the pot (rounded up, as a season pass share may be taken out).
  if (entryFee > 0) {
    const entries = Math.ceil(pot / entryFee - 1e-9);
    for (let i = Math.max(1, entries); i < sorted.length; i++) {
      sorted[0] = money(sorted[0] + sorted[i]);
      sorted[i] = 0;
    }
  }
  const [first, second, third] = sorted;
  return { first, second, third };
}

export function ordinal(place: number) {
  return place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : `${place}th`;
}

function trim(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

// How a rule reads, e.g. "67.5% of what's left", "2× the entry fee", "$60", "the rest".
export function describeRule(rule: PayoutRule, hasFixed: boolean) {
  if (rule.mode === 'rest') return 'the rest';
  if (rule.mode === 'fixed') return `$${trim(rule.value)}`;
  if (rule.mode === 'fee') return rule.value === 1 ? 'their entry fee back' : `${trim(rule.value)}× the entry fee`;
  return hasFixed ? `${trim(rule.value)}% of what's left` : `${trim(rule.value)}% of the pot`;
}

// The founder pool's plan: 3rd doubles their money, 1st gets 67.5% of what's left (about double
// 2nd), 2nd gets the rest, to the nearest $5. A $600 pot pays $365 / $175 / $60.
export const FOUNDER_PAYOUT_PLAN: PayoutPlan = {
  places: [
    { mode: 'percent', value: 67.5 },
    { mode: 'rest', value: 0 },
    { mode: 'fee', value: 2 },
  ],
  roundTo: 5,
};

// ── Season pass reimbursement ─────────────────────────────────────────────────
// The commissioner pays for the league's season pass; it's paid back out of the five tournament
// pots, an equal share from each, before the places are paid. An upgrade bought mid-season is
// spread over the events that haven't started yet, and a share an event can't cover (no entry
// fee, or a tiny pot) rolls on to the next ones. Shares are whole dollars (the pass total is
// rounded up, so $49.99 comes back as five $10 shares).
//
// `passes`: each pass or upgrade bought for the season, its price and when it was bought.
// `events`: the season's tournaments in order, with when each locks and its pot (entry fee ×
// entries). An event's share counts only passes bought before it locked, so it never changes
// once the event is under way. Returns each event's share.
export function seasonPassShares(
  passes: { usd: number; at: number }[],
  events: { lockAt: number; pot: number }[],
  now = Date.now(),
): number[] {
  let taken = 0;
  return events.map((event, i) => {
    const cutoff = now >= event.lockAt ? event.lockAt : Infinity;
    const cost = Math.ceil(passes.filter((p) => p.at < cutoff).reduce((sum, p) => sum + p.usd, 0) - 0.001);
    const owed = Math.max(0, cost - taken);
    const left = events.length - i;
    const want = left > 1 ? Math.round(owed / left) : owed;
    const share = Math.max(0, Math.min(want, Math.floor(event.pot)));
    taken += share;
    return share;
  });
}
