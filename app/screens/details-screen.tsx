'use client';

import { VenmoMark } from '../venmo-mark';
import { formatMoney, formatVenmo } from '@/app/lib/venmo';
import type { PoolPage } from '../pool-page-state';
import { ordinal, type PayoutPlan } from '@/app/lib/payout-plan';
import { REPORT_TOURNAMENTS } from '../pool-data';
import { HowToVideoCard } from '../how-to-video';
import { useTip, useTipsSettings } from '../tips';
import { TournamentNameInline } from '../tournament-wordmark';

// A payout plan in plain words. Fixed amounts come first, since the percentages are of what's left:
// "3rd place doubles their entry fee, then 1st place gets 70% of the remaining pot and 2nd place gets the rest".
function describePlan(plan: PayoutPlan, feeWord: string) {
  const hasFixed = plan.places.some((r) => r.mode === 'fixed' || r.mode === 'fee');
  const say = (r: PayoutPlan['places'][number], i: number) => {
    const who = `${ordinal(i + 1)} place`;
    if (r.mode === 'fee') return r.value === 2 ? `${who} doubles their ${feeWord}` : `${who} gets ${r.value}× the ${feeWord}`;
    if (r.mode === 'fixed') return `${who} gets ${formatMoney(r.value)}`;
    if (r.mode === 'percent') return `${who} gets ${r.value}% of the ${hasFixed ? 'remaining pot' : 'pot'}`;
    return `${who} gets the rest`;
  };
  const list = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '';
  const isFixed = (r: PayoutPlan['places'][number]) => r.mode === 'fixed' || r.mode === 'fee';
  const first = plan.places.map((r, i) => isFixed(r) ? say(r, i) : '').filter(Boolean);
  const then = plan.places.map((r, i) => !isFixed(r) ? say(r, i) : '').filter(Boolean);
  return first.length && then.length ? `${list(first)}, then ${list(then)}` : list(first.length ? first : then);
}

// The Details tab: how the pool works. The scoring and cap are the same everywhere; the money lines
// (entry fee, payouts, how to pay, the season pool) are written from what this league's
// commissioner has set up. `p` is the page's state (usePoolPage()).
export function DetailsScreen({ p }: { p: PoolPage }) {
  const {
    selectedTournament,
    setShowTiebreakerRules,
    pool,
    isMobile,
    isFounderPool,
    headerSolid,
  } = p;
  const introTip = useTip<HTMLButtonElement>('details-intro');
  const tipsSettings = useTipsSettings();
  const openTheme = selectedTournament === 'open';
  // What this league has set up, for this tournament.
  const tournamentName = REPORT_TOURNAMENTS.find((t) => t.id === selectedTournament)?.label ?? 'this tournament';
  const fee = pool?.entryFees?.[selectedTournament] ?? 0;
  const amounts = pool?.payouts?.[selectedTournament];
  const paid = amounts ? [amounts.first, amounts.second, amounts.third].filter((n) => n > 0) : [];
  const plan = pool?.payoutPlan ?? null;
  const passShare = !pool?.payoutInfo?.[selectedTournament]?.manual ? pool?.payoutInfo?.[selectedTournament]?.passShare ?? 0 : 0;
  const venmoOn = pool?.venmoEnabled !== false && !!pool?.venmo;
  const season = pool?.poolSeason;
  const seasonPool = season ? pool?.seasonPools?.[season] : undefined;
  const moneyLines = [
    fee > 0 || paid.length > 0
      ? <>{fee > 0 ? <>Entry fee for <TournamentNameInline id={selectedTournament} fallback={tournamentName} />: <strong>{formatMoney(fee)}</strong>. </> : null}{plan && !pool?.payoutInfo?.[selectedTournament]?.manual
          ? <><strong>{plan.places.length === 1 ? 'Winner takes all' : `Top ${plan.places.length} paid`}</strong>: {describePlan(plan, 'entry fee')}.</>
          : paid.length ? <><strong>{paid.length === 1 ? 'Winner takes all' : `Top ${paid.length} paid`}.</strong></> : <>Your commissioner will set the payouts.</>}
          {passShare > 0 ? <> <strong>{formatMoney(passShare)}</strong> from each pot pays your commissioner back for the league&apos;s season pass, split evenly across the 5 tournaments.</> : null}
          </>
      : <>No entry fee for <TournamentNameInline id={selectedTournament} fallback={tournamentName} />: <strong>bragging rights only.</strong></>,
    fee > 0
      ? venmoOn
        ? <>Pay with one tap on <VenmoMark tone="blue" height="0.9em" /> when you submit your picks{pool?.venmo ? <> (to <strong>{formatVenmo(pool.venmo.handle)}</strong>)</> : null}.</>
        : pool?.paymentNote
          ? <>How to pay: <strong>{pool.paymentNote}</strong></>
          : <>Ask your commissioner how to pay.</>
      : null,
    seasonPool?.enabled && seasonPool.fee
      ? <><strong>Season pool:</strong> {formatMoney(seasonPool.fee)} buy-in. Points from every tournament add up, and the leader after The Open wins{seasonPool.plan ? <> ({describePlan(seasonPool.plan, 'buy-in')})</> : null}. See <strong>Reports → Season Standings</strong>.</>
      : null,
  ].filter(Boolean);
  return (
    <main style={{ marginTop: isMobile ? 12 : 24 }}>
            <HowToVideoCard isMobile={isMobile} gold={selectedTournament === 'open'} accent={headerSolid} venmo={venmoOn} places={plan && !pool?.payoutInfo?.[selectedTournament]?.manual ? plan.places.length : paid.length || 3} buttonRef={introTip} />
            {tipsSettings ? (
              <div style={{ textAlign: 'right', marginTop: isMobile ? -4 : -8, marginBottom: isMobile ? 8 : 12, fontSize: 12 }}>
                <button type="button" onClick={tipsSettings.tipsOff ? tipsSettings.showTipsAgain : () => tipsSettings.setTipsOff(true)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: selectedTournament === 'open' ? '#1a1a1a' : '#4b5d70', fontWeight: 600, fontSize: 12, textDecoration: 'underline' }}>
                  {tipsSettings.tipsOff ? 'Show app tips again' : 'Turn off app tips'}
                </button>
              </div>
            ) : null}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1.4fr', gap: isMobile ? 10 : 16, alignItems: isMobile ? 'start' : 'stretch' }}>

              <div style={{ display: 'contents' }}>

                {/* ── Card 1: How It Works ── */}
                <section style={{ background: selectedTournament === 'open' ? '#F4BC41' : '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 18px 40px rgba(9,34,51,0.08)', borderTop: `3px solid ${headerSolid}`, gridColumn: isMobile ? undefined : '1', gridRow: isMobile ? undefined : '1', order: 2 }}>
                  <div style={{ padding: isMobile ? 14 : 22 }}>
                    <div style={{ fontSize: isMobile ? 11 : 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: headerSolid, marginBottom: isMobile ? 10 : 14 }}>How It Works</div>
                    <div style={{ display: 'grid', gap: 0 }}>
                      {([
                        <>For each major tournament and The Players Championship, members select <strong>6 golfers</strong>. Each golfer has a salary assigned based on their odds to win.</>,
                        <>Participants have a fixed salary cap of <strong>$50,000</strong> to build their 6-player roster.</>,
                        <>Golfers <strong>can be picked more than once per season.</strong> Points are awarded hole-by-hole plus tournament standings. Cut players receive <strong>−10 pts.</strong></>,
                        <>All <strong>6 golfers</strong> on your roster contribute to your total score.</>,
                        ...moneyLines,
                        <>Complete breakdown of tiebreak rules can be found <span onClick={() => setShowTiebreakerRules(true)} style={{ textDecoration: 'underline', textUnderlineOffset: 2, cursor: 'pointer', fontWeight: 700 }}>here</span>.</>,
                      ]).map((text, i, arr) => (
                        <div key={i} style={{ borderLeft: `3px solid ${headerSolid}`, paddingLeft: isMobile ? 10 : 14, paddingTop: isMobile ? 7 : 9, paddingBottom: isMobile ? 7 : 9, marginLeft: 2, borderBottom: i < arr.length - 1 ? (selectedTournament === 'open' ? '1px solid rgba(0,0,0,0.08)' : '1px solid #f0f3f6') : 'none', fontSize: isMobile ? 12 : 14, color: selectedTournament === 'open' ? '#000000' : '#374151', lineHeight: 1.55 }}>
                          {text}
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

              </div>{/* end left column */}

              {/* ── Card 3: Scoring System (right column) ── */}
              {(() => {
                const posColor = selectedTournament === 'masters' ? '#2c6449' : '#173b63';
                const isGoldTheme = selectedTournament === 'open';
                const sectionHeaderBg = selectedTournament === 'players' ? '#E0AB43' : selectedTournament === 'masters' ? '#2c6449' : (selectedTournament === 'pga' || selectedTournament === 'us-open' || selectedTournament === 'open') ? '#173b63' : '#f0f4f8';
                const sectionHeaderColor = sectionHeaderBg === '#f0f4f8' ? '#607282' : '#fff';
                const group = (title: string, items: Array<[string, string, boolean?]>) => (
                  <div style={{ background: isGoldTheme ? '#F4BC41' : '#fff', borderRadius: 10, border: '1.5px solid #000000', overflow: 'hidden', marginBottom: 7 }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: sectionHeaderColor, letterSpacing: '0.12em', textTransform: 'uppercase', padding: '5px 10px 4px', background: sectionHeaderBg }}>{title}</div>
                    {items.map(([label, pts, neg], i) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 10px', borderBottom: i < items.length - 1 ? (isGoldTheme ? '1px solid rgba(0,0,0,0.08)' : '1px solid #f0f3f6') : 'none' }}>
                        <span style={{ fontWeight: 600, fontSize: isMobile ? 11 : 12, color: '#000000' }}>{label}</span>
                        <span style={{ fontWeight: 800, fontSize: isMobile ? 12 : 13, color: neg ? '#cc2944' : posColor }}>{pts}</span>
                      </div>
                    ))}
                  </div>
                );
                return (
                  <section style={{ background: isGoldTheme ? '#F4BC41' : '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 18px 40px rgba(9,34,51,0.08)', borderTop: `3px solid ${headerSolid}`, gridColumn: isMobile ? undefined : '2', gridRow: isMobile ? undefined : '1', order: 3 }}>
                    <div style={{ padding: isMobile ? '12px 14px 0' : '16px 22px 0' }}>
                      <div style={{ fontSize: isMobile ? 11 : 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: headerSolid, marginBottom: isMobile ? 10 : 14 }}>Scoring System</div>
                    </div>
                    <div style={{ padding: isMobile ? '0 14px 14px' : '0 22px 22px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: isMobile ? 6 : 10, alignItems: 'start' }}>
                        <div>
                          {group('Strokes', [['Triple+', '−5 pts', true], ['Double', '−3 pts', true], ['Bogey', '−1 pts', true], ['Par', '+.5 pts'], ['Birdie', '+3 pts'], ['Eagle', '+8 pts'], ['Hole in One', '+10 pts'], ['Albatross', '+13 pts']])}
                          {group('Bonuses', [['3 Birdie Streak', '+4 pts'], ['No Bogey Rnd', '+5 pts'], ['Tourn Low Rnd', '+6 pts']])}
                          {group('Round Leaders', [['Rnd 1 Leader', '+5 pts'], ['Rnd 2 Leader', '+5 pts'], ['Rnd 3 Leader', '+5 pts']])}
                        </div>
                        <div>
                          {group('Finishing Position', [['🥇 1st Place', '+40 pts'], ['🥈 2nd Place', '+25 pts'], ['🥉 3rd Place', '+20 pts'], ['4th Place', '+18 pts'], ['5th Place', '+16 pts'], ['6th Place', '+14 pts'], ['7th Place', '+12 pts'], ['8th Place', '+10 pts'], ['9th Place', '+9 pts'], ['10th Place', '+8 pts'], ['11–15th', '+7 pts'], ['16–20th', '+6 pts'], ['21–25th', '+5 pts'], ['26–30th', '+3 pts'], ['31–40th', '+1 pt'], ['Missed Cut', '−10 pts', true]])}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}

              {/* ── Questions: below Scoring System ── */}
                <section style={{ background: selectedTournament === 'open' ? '#F4BC41' : '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 18px 40px rgba(9,34,51,0.08)', borderTop: `3px solid ${headerSolid}`, gridColumn: isMobile ? undefined : '1 / -1', order: 4, padding: isMobile ? 14 : 22 }}>
                  {/* With Venmo on, the commissioner's Venmo sits beside the Questions box. */}
                  <div style={{ display: 'grid', gridTemplateColumns: venmoOn ? 'minmax(0, 1.4fr) minmax(0, 1fr)' : '1fr', gap: isMobile ? 6 : 10 }}>
                    <div style={{ border: openTheme ? '1.5px solid #000000' : '1px solid #dce8f5', borderRadius: isMobile ? 10 : 12, padding: isMobile ? '8px 10px' : '10px 14px', background: openTheme ? '#F4BC41' : '#fff', minWidth: 0 }}>
                      <div style={{ fontSize: venmoOn && isMobile ? 8.5 : 9, textTransform: 'uppercase', fontWeight: 800, color: openTheme ? headerSolid : '#5b6b79', letterSpacing: venmoOn ? '0.04em' : '0.07em', whiteSpace: 'nowrap' }}>{venmoOn ? 'Questions? Ask the Commish' : 'Questions? Ask your commissioner'}</div>
                      {isFounderPool ? (
                        <div style={{ marginTop: 6 }}>
                          <div style={{ fontSize: isMobile ? 13 : 15, fontWeight: 800, color: '#173b63' }}>Clayton Tucker</div>
                          <a href="tel:+13256658299" style={{ fontSize: isMobile ? 12 : 13, color: openTheme ? headerSolid : '#3d95ce', textDecoration: 'none', fontWeight: 600 }}>(325) 665-8299</a>
                        </div>
                      ) : (pool?.commissioners ?? []).map((c) => (
                        <div key={c.id} style={{ marginTop: 6 }}>
                          <div style={{ fontSize: isMobile ? 13 : 15, fontWeight: 800, color: '#173b63' }}>{c.name}</div>
                          <a href={`mailto:${c.email}`} style={{ fontSize: isMobile ? 12 : 13, color: openTheme ? headerSolid : '#3d95ce', textDecoration: 'none', fontWeight: 600, overflowWrap: 'anywhere' }}>{c.email}</a>
                        </div>
                      ))}
                    </div>
                    {venmoOn && pool?.venmo ? (
                      <div style={{ border: openTheme ? '1.5px solid #000000' : '1px solid #dce8f5', borderRadius: isMobile ? 10 : 12, padding: isMobile ? '8px 10px' : '10px 14px', background: openTheme ? '#F4BC41' : '#fff', minWidth: 0 }}>
                        <div style={{ height: 11, display: 'flex', alignItems: 'center' }}><VenmoMark tone="blue" height="11px" /></div>
                        <div style={{ marginTop: 6, fontSize: isMobile ? 13 : 15, fontWeight: 800, color: '#173b63', overflowWrap: 'anywhere' }}>{formatVenmo(pool.venmo.handle)}</div>
                      </div>
                    ) : null}
                  </div>
                </section>

            </div>
          </main>
  );
}
