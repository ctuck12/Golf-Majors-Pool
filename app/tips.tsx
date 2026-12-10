'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PlayCircle, Sparkles } from 'lucide-react';

// First-time tips: a small bubble pointing at a button, one at a time, for the features the how-to
// video shows. Rules, so it never feels like a lecture:
//  - A tip shows only when its button is actually on screen (and only when it applies, e.g. the
//    cut-line tip during round 2), so they spread out over a member's first tournament or two.
//  - One tip at a time, and after "Got it" the next one waits until something new comes on screen
//    (another tab, a pop-up), so it's never several in a row.
//  - Each tip shows once, and tapping the thing it points at counts as "Got it". Seen tips are
//    saved to the account (and this device), and "Turn off tips" stops them; "Show tips again"
//    (Details tab) starts over.
// Screens attach a tip with `ref={useTip('tip-id', whenItApplies)}` on the element it points at.

export type TipId =
  | 'standings-make-picks'
  | 'pick-info'
  | 'pick-add'
  | 'pick-tiebreak'
  | 'entry-history'
  | 'entry-paid'
  | 'details-intro'
  | 'live-member'
  | 'roster-card'
  | 'roster-photo'
  | 'roster-round'
  | 'roster-missed'
  | 'scorecard-prev'
  | 'live-bonus'
  | 'live-cut'
  | 'lb-picked'
  | 'lb-total'
  | 'reports-menu'
  | 'commish-message'
  | 'commish-invite'
  | 'commish-fees'
  | 'commish-tracker'
  | 'commish-payouts'
  | 'commish-guide';

// In priority order: when two could show at once, the earlier one goes first.
const TIPS: { id: TipId; text: ReactNode }[] = [
  { id: 'roster-card', text: <>Tap a golfer&apos;s card for their <b>points breakdown</b>: every hole and what it earned.</> },
  { id: 'roster-photo', text: <>Tap a golfer&apos;s <b>picture</b> for their player info: bio, stats and results.</> },
  { id: 'roster-round', text: <>Tap the <b>round score</b> to open their live scorecard.</> },
  { id: 'roster-missed', text: <>Tap <b>Missed Cut</b> to see the two rounds that caused it.</> },
  { id: 'scorecard-prev', text: <>Tap <b>Previous Rounds</b> to see their earlier scorecards.</> },
  { id: 'pick-info', text: <>Tap the <b>i</b> next to any golfer to scout them: bio, stats and how they&apos;ve played this course.</> },
  { id: 'pick-add', text: <>Tap <b>+</b> to add a golfer. Your 6 must fit under the <b>$50,000</b> cap.</> },
  { id: 'pick-tiebreak', text: <>Tiebreaker: guess the <b>winner&apos;s total strokes</b> (like 274), then submit.</> },
  { id: 'standings-make-picks', text: <>Picks are open! Tap <b>Make Picks</b> to build your team.</> },
  { id: 'live-member', text: <>Points update <b>live</b>, bonus points included. Tap any member to see their roster.</> },
  { id: 'live-bonus', text: <>Tap <b>Bonus Points</b> to see who&apos;s earned extra points.</> },
  { id: 'live-cut', text: <>That&apos;s the <b>projected cut line</b>. Golfers who miss the cut lose 10 points.</> },
  { id: 'lb-picked', text: <>Tap <b>Picked Only</b> to see just the golfers someone in your pool picked.</> },
  { id: 'lb-total', text: <>Hidden tip: tap <b>Total</b> to sort by today&apos;s round and see who&apos;s going low.</> },
  { id: 'entry-history', text: <>Tap <b>⋮</b> to see your picks for every event this season.</> },
  { id: 'entry-paid', text: <>Already paid your commissioner? Tap <b>I already paid</b> so they know.</> },
  { id: 'details-intro', text: <>Everything about your pool lives here: the entry fee, payouts and how scoring works.</> },
  { id: 'reports-menu', text: <><b>Reports</b> has season standings, everyone&apos;s pick history and the Hall of Champions.</> },
  // Commissioners, the first time they open their hub: their most important tools, one after another.
  { id: 'commish-message', text: <>Tournament week: <b>Message Your Pool</b> sends your members a ready-made text or app notification with the lock time, fee, payouts and link.</> },
  { id: 'commish-invite', text: <>Add members here: tap <b>Leagues</b> to share your <b>invite</b> and league code.</> },
  { id: 'commish-fees', text: <>Set your <b>entry fee</b> and how members pay you.</> },
  { id: 'commish-tracker', text: <>See <b>who has paid</b> their entry fee, and mark people paid.</> },
  { id: 'commish-payouts', text: <>Choose how the pot is split. Members see the <b>payouts</b> live on the leaderboard.</> },
  { id: 'commish-guide', text: <>New to running a pool? The <b>Commissioner Guide</b> walks through a season, start to finish.</> },
];
// Commissioner tips are a short guided tour: once one is on screen the rest follow, one after
// another, each scrolled into view with the rest of the screen dimmed and locked until "Next" or
// "Skip tour". They show even if member tips were turned off, and "Skip tour" stops just these.
const isCommish = (id: string) => id.startsWith('commish-');
const COMMISH_OFF = 'commish-off';
const ORDER = new Map(TIPS.map((t, i) => [t.id, i]));
const WELCOME = 'welcome';
const STORE_KEY = 'gmp-tips';
export const OPEN_HOW_TO_EVENT = 'gmp-open-how-to';

type TipsState = { off: boolean; seen: string[] };

type Ctx = {
  register: (id: TipId, el: HTMLElement | null, when: boolean) => void;
  welcomeOpen: boolean;
  tipsOff: boolean;
  setTipsOff: (off: boolean) => void;
  showTipsAgain: () => void;
};
const TipsContext = createContext<Ctx | null>(null);

function readLocal(userId: string): TipsState | null {
  try {
    const raw = window.localStorage.getItem(`${STORE_KEY}:${userId}`);
    return raw ? (JSON.parse(raw) as TipsState) : null;
  } catch {
    return null;
  }
}
function writeLocal(userId: string, state: TipsState) {
  try {
    window.localStorage.setItem(`${STORE_KEY}:${userId}`, JSON.stringify(state));
  } catch {
    // Private mode: the account copy still has it.
  }
}
function save(body: Record<string, unknown>) {
  void fetch('/api/account/tips', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
}

export function TipsProvider({
  userId,
  serverTips,
  onWatchVideo,
  children,
}: {
  userId: string | null;
  serverTips: TipsState | undefined;
  // Opens the how-to video (from the welcome card).
  onWatchVideo: () => void;
  children: ReactNode;
}) {
  const [state, setState] = useState<TipsState | null>(null);
  const [anchors, setAnchors] = useState<Map<TipId, HTMLElement>>(() => new Map());
  // After "Got it", what was already on screen stays quiet; something new can show a tip.
  const [quiet, setQuiet] = useState<Set<TipId>>(() => new Set());
  const [, setTick] = useState(0);
  // The tip on screen stays until "Got it" or its spot leaves the screen; a new one only appears
  // once scrolling has stopped, so tips don't flash up and vanish while scrolling past.
  const [shownId, setShownId] = useState<TipId | null>(null);
  const [settled, setSettled] = useState(true);
  // Tour steps that couldn't be shown (their spot never came into view, or something covered it):
  // passed over for this visit so the tour never leaves the screen locked with no tip showing.
  const [stuck, setStuck] = useState<Set<TipId>>(() => new Set());
  const settleTimer = useRef<number | undefined>(undefined);
  // The commissioner tour, once started, keeps going (scrolling to each step) until it runs out.
  const [tourRunning, setTourRunning] = useState(false);
  const tourRunningRef = useRef(false);

  // The account's copy, merged with this device's (whichever has seen more).
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!userId) {
      loadedFor.current = null;
      return;
    }
    if (loadedFor.current === userId || !serverTips) return;
    loadedFor.current = userId;
    const local = readLocal(userId);
    const merged: TipsState = {
      off: local?.off ?? serverTips.off,
      seen: [...new Set([...(serverTips.seen ?? []), ...(local?.seen ?? [])])],
    };
    setState(merged);
  }, [userId, serverTips]);

  const update = useCallback(
    (next: TipsState, body: Record<string, unknown>) => {
      setState(next);
      if (userId) writeLocal(userId, next);
      save(body);
    },
    [userId],
  );

  const register = useCallback((id: TipId, el: HTMLElement | null, when: boolean) => {
    setAnchors((current) => {
      const has = current.get(id);
      const want = el && when ? el : null;
      if (has === want || (!has && !want)) return current;
      const next = new Map(current);
      if (want) next.set(id, want);
      else next.delete(id);
      return next;
    });
    if (!el || !when) {
      // Gone from the screen: it may show again (if still unseen) next time it comes back.
      setQuiet((current) => {
        if (!current.has(id)) return current;
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }, []);

  const seen = useMemo(() => new Set(state?.seen ?? []), [state]);
  const enabled = !!userId && !!state && !state.off;
  const commishEnabled = !!userId && !!state && !seen.has(COMMISH_OFF);
  const welcomeOpen = enabled && !seen.has(WELCOME);

  // Re-check positions while a tip could show (scrolling, pop-ups opening, live updates).
  useEffect(() => {
    if ((!enabled && !commishEnabled) || anchors.size === 0) return;
    const bump = () => setTick((t) => t + 1);
    const onScroll = () => {
      setSettled(false);
      window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(() => setSettled(true), tourRunningRef.current ? 300 : 800);
      bump();
    };
    const timer = window.setInterval(bump, 700);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', bump);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(settleTimer.current);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', bump);
    };
  }, [enabled, commishEnabled, anchors.size]);

  let active: { id: TipId; el: HTMLElement; rect: DOMRect } | null = null;
  // The tour step that's off screen and needs scrolling to.
  let scrollTo: TipId | null = null;
  // Whether the commissioner tour has steps left right now (keeps the screen dimmed between steps).
  let tourOn = false;
  // The tour step that's next, shown or not.
  let tourHead: TipId | null = null;
  if ((enabled || commishEnabled) && !welcomeOpen && typeof window !== 'undefined') {
    const candidates = [...anchors.entries()]
      .filter(([id]) => !seen.has(id) && !quiet.has(id) && !stuck.has(id) && (isCommish(id) ? commishEnabled : enabled))
      .sort((a, b) => (ORDER.get(a[0]) ?? 99) - (ORDER.get(b[0]) ?? 99))
      .filter(([, el]) => el.isConnected);
    // What's at a point, skipping the tip's own bubble, ring and backdrop: under a pop-up, it isn't on screen.
    const uncovered = (el: HTMLElement, rect: DOMRect) => {
      const x = Math.min(Math.max(rect.left + Math.min(rect.width / 2, 20), 1), window.innerWidth - 1);
      const y = Math.min(Math.max(rect.top + Math.min(rect.height / 2, 14), 1), window.innerHeight - 1);
      const hit = document.elementsFromPoint(x, y).find((node) => !(node as HTMLElement).closest?.('[data-gmp-tip]'));
      return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
    };
    const inView = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      const ok = rect.width > 0 && rect.height > 0 && rect.top >= 8 && rect.top < window.innerHeight - 60 && rect.left < window.innerWidth && rect.right > 0;
      return ok && uncovered(el, rect) ? rect : null;
    };

    // The commissioner tour: starts once one of its spots is on screen, then goes in order.
    const tour = candidates.filter(([id]) => isCommish(id));
    if (tour.length > 0 && (tourRunning || tour.some(([, el]) => inView(el)))) {
      tourOn = true;
      const [id, el] = tour[0];
      tourHead = id;
      const rect = settled ? inView(el) : null;
      if (rect) active = { id, el, rect };
      else if (settled) scrollTo = id;
    } else {
      // Member tips. While the screen is scrolling the tip steps aside (rather than sliding along
      // with it), and comes back once scrolling stops: the same one if its spot is still in view.
      const members = candidates.filter(([id]) => !isCommish(id));
      if (settled) {
        const current = shownId ? members.find(([id]) => id === shownId) : undefined;
        const pick = current && inView(current[1]) ? current : members.find(([, el]) => inView(el));
        if (pick) active = { id: pick[0], el: pick[1], rect: pick[1].getBoundingClientRect() };
      }
    }
  }
  // Remember which tip is up (adjusting state while rendering, as React allows, without a loop).
  // While scrolling nothing shows, but the tip that was up is kept so it can come back.
  const activeId: TipId | null = active ? (active as { id: TipId }).id : null;
  if (settled && activeId !== shownId) setShownId(activeId);
  const tourStep = activeId && isCommish(activeId) ? activeId : null;
  if (tourOn !== tourRunning) setTourRunning(tourOn);

  useEffect(() => {
    tourRunningRef.current = tourOn;
  }, [tourOn]);

  // Safety net: the screen is dimmed and locked for the tour but no tip is showing. Give it a
  // moment (scrolling to the step), then pass over that step; with none left, the tour ends.
  useEffect(() => {
    if (!tourOn || activeId || !tourHead) return;
    const head = tourHead;
    const timer = window.setTimeout(() => setStuck((current) => new Set([...current, head])), 2500);
    return () => window.clearTimeout(timer);
  }, [tourOn, activeId, tourHead]);
  const skipStuckStep = () => {
    if (!activeId && tourHead) {
      const head = tourHead;
      setStuck((current) => new Set([...current, head]));
    }
  };

  // Bring the next tour step into view.
  useEffect(() => {
    if (!scrollTo) return;
    const el = anchors.get(scrollTo);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // A smooth scroll can be cut short (or skipped, e.g. while the phone is screen recording): jump there.
    const retry = window.setTimeout(() => el?.scrollIntoView({ block: 'center' }), 1200);
    return () => window.clearTimeout(retry);
  }, [scrollTo, anchors]);

  // While the tour is up, the screen behind it doesn't scroll.
  useEffect(() => {
    if (!tourOn) return;
    const block = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };
    const keys = (e: KeyboardEvent) => {
      if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key) && !(e.target as HTMLElement)?.closest?.('button')) e.preventDefault();
    };
    window.addEventListener('wheel', block, { passive: false });
    window.addEventListener('touchmove', block, { passive: false });
    window.addEventListener('keydown', keys);
    return () => {
      window.removeEventListener('wheel', block);
      window.removeEventListener('touchmove', block);
      window.removeEventListener('keydown', keys);
    };
  }, [tourOn]);

  // "2 of 6": the tour's spots on this screen, counting the ones already seen.
  const tourIds = TIPS.map((t) => t.id).filter((id) => isCommish(id) && anchors.has(id));
  const tourCount = tourIds.length;
  const tourIndex = tourStep ? tourIds.filter((id) => seen.has(id)).length + 1 : 0;

  const dismiss = (id: TipId) => {
    if (!state) return;
    setQuiet(new Set([...anchors.keys()].filter((other) => !(isCommish(id) && isCommish(other)))));
    update({ ...state, seen: [...new Set([...state.seen, id])] }, { seen: [id] });
  };
  const turnOff = (id: TipId) => {
    if (!state) return;
    if (isCommish(id)) update({ ...state, seen: [...new Set([...state.seen, COMMISH_OFF])] }, { seen: [COMMISH_OFF] });
    else update({ ...state, off: true }, { off: true });
  };

  // Tapping the thing a member tip points at counts as "Got it": they've just done what it says.
  const dismissRef = useRef(dismiss);
  useEffect(() => {
    dismissRef.current = dismiss;
  });
  const activeEl = active ? (active as { el: HTMLElement }).el : null;
  const memberTip = activeId && !isCommish(activeId) ? activeId : null;
  useEffect(() => {
    if (!memberTip || !activeEl) return;
    const onTap = (e: Event) => {
      if (e.target instanceof Node && activeEl.contains(e.target)) dismissRef.current(memberTip);
    };
    document.addEventListener('click', onTap, true);
    return () => document.removeEventListener('click', onTap, true);
  }, [memberTip, activeEl]);

  const ctx: Ctx = {
    register,
    welcomeOpen,
    tipsOff: !!state?.off,
    setTipsOff: (off) => state && update({ ...state, off }, { off }),
    showTipsAgain: () => {
      setQuiet(new Set());
      update({ off: false, seen: [WELCOME] }, { reset: true, seen: [WELCOME] });
    },
  };

  return (
    <TipsContext.Provider value={ctx}>
      {children}
      {tourOn && typeof document !== 'undefined'
        ? createPortal(
            // Blocks taps on the screen behind the tour; dims it between steps (the spotlight
            // ring does the dimming while a step is up, leaving its spot lit).
            // A tap on it while no tip is showing moves the tour along (never a dead, locked screen).
            <div
              aria-hidden="true"
              data-gmp-tip=""
              onClick={skipStuckStep}
              style={{ position: 'fixed', inset: 0, zIndex: 2999, background: tourStep ? 'transparent' : 'rgba(9,20,34,0.6)', touchAction: 'none' }}
            />,
            document.body,
          )
        : null}
      {active && typeof document !== 'undefined'
        ? createPortal(
            <TipBubble
              key={active.id}
              rect={active.rect}
              text={TIPS[ORDER.get(active.id)!].text}
              tour={tourStep ? { step: Math.min(tourIndex, tourCount), count: tourCount } : null}
              onGotIt={() => dismiss(active!.id)}
              onTurnOff={() => turnOff(active!.id)}
            />,
            document.body,
          )
        : null}
      {welcomeOpen && typeof document !== 'undefined'
        ? createPortal(
            <WelcomeCard
              onVideo={() => {
                if (state) update({ ...state, seen: [...new Set([...state.seen, WELCOME])] }, { seen: [WELCOME] });
                onWatchVideo();
              }}
              onTips={() => state && update({ ...state, seen: [...new Set([...state.seen, WELCOME])] }, { seen: [WELCOME] })}
              onNoThanks={() => state && update({ off: true, seen: [...new Set([...state.seen, WELCOME])] }, { off: true, seen: [WELCOME] })}
            />,
            document.body,
          )
        : null}
    </TipsContext.Provider>
  );
}

// Attach to the element a tip points at: `<button ref={useTip('pick-add', canAdd)}>`.
export function useTip<T extends HTMLElement = HTMLElement>(id: TipId, when = true) {
  const ctx = useContext(TipsContext);
  const register = ctx?.register;
  const elRef = useRef<T | null>(null);
  const whenRef = useRef(when);
  useEffect(() => {
    whenRef.current = when;
    register?.(id, elRef.current, when);
  }, [register, id, when]);
  useEffect(() => () => register?.(id, null, false), [register, id]);
  return useCallback(
    (el: T | null) => {
      elRef.current = el;
      register?.(id, el, whenRef.current);
    },
    [register, id],
  );
}

export function useTipsSettings() {
  const ctx = useContext(TipsContext);
  return ctx ? { tipsOff: ctx.tipsOff, setTipsOff: ctx.setTipsOff, showTipsAgain: ctx.showTipsAgain } : null;
}

const BUBBLE_W = 290;

function TipBubble({
  rect,
  text,
  tour,
  onGotIt,
  onTurnOff,
}: {
  rect: DOMRect;
  text: ReactNode;
  // A commissioner tour step: spotlight (the rest of the screen dimmed), step count, Next / Skip tour.
  tour: { step: number; count: number } | null;
  onGotIt: () => void;
  onTurnOff: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(110);
  useEffect(() => {
    if (ref.current) setHeight(ref.current.offsetHeight);
  }, [text]);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(BUBBLE_W, vw - 24);
  const anchorX = Math.min(Math.max(rect.left + Math.min(rect.width / 2, 120), 16), vw - 16);
  const left = Math.min(Math.max(anchorX - width / 2, 12), vw - width - 12);
  const below = rect.bottom + 12 + height < vh - 8 || rect.top - 12 - height < 8;
  const anchorBottom = Math.min(rect.bottom, vh - 20);
  // Always on screen, whatever the spot's position.
  const top = Math.min(Math.max(below ? anchorBottom + 12 : rect.top - 12 - height, 8), Math.max(8, vh - height - 8));
  const arrowLeft = Math.min(Math.max(anchorX - left - 8, 14), width - 30);
  const ring = tour ? 6 : 4;
  const last = !!tour && tour.step >= tour.count;

  return (
    <>
      {/* A soft ring around what the tip is about. On a tour step its shadow also dims everything
          else, leaving the spot lit. */}
      <div
        aria-hidden="true"
        className={tour ? undefined : 'gmp-tip-ring'}
        data-gmp-tip=""
        style={{
          position: 'fixed',
          left: rect.left - ring,
          top: rect.top - ring,
          width: rect.width + ring * 2,
          height: Math.min(rect.height, vh - rect.top) + ring * 2,
          borderRadius: tour ? 16 : 12,
          border: '2.5px solid #4cb4f5',
          boxShadow: tour ? '0 0 0 4px rgba(76,180,245,0.3), 0 0 0 200vmax rgba(9,20,34,0.6)' : '0 0 0 4px rgba(76,180,245,0.25)',
          pointerEvents: 'none',
          zIndex: 3000,
        }}
      />
      <div
        ref={ref}
        role="dialog"
        aria-label="Tip"
        className="gmp-tip-bubble"
        data-gmp-tip=""
        style={{ position: 'fixed', left, top, width, boxSizing: 'border-box', background: '#173b63', color: '#fff', borderRadius: 14, padding: '12px 14px 10px', boxShadow: '0 14px 34px rgba(9,34,51,0.35)', zIndex: 3001, fontFamily: 'inherit' }}
      >
        <span
          aria-hidden="true"
          style={{ position: 'absolute', left: arrowLeft, [below ? 'top' : 'bottom']: -7, width: 16, height: 16, background: '#173b63', transform: 'rotate(45deg)', borderRadius: 3 }}
        />
        <div style={{ position: 'relative', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <Sparkles size={16} color="#7cc4ff" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 14, lineHeight: 1.4 }}>{text}</div>
        </div>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
          {last ? (
            <span />
          ) : (
            <button type="button" onClick={onTurnOff} style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {tour ? 'Skip tour' : 'Turn off tips'}
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {tour ? (
              <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.62)' }}>
                {tour.step} of {tour.count}
              </span>
            ) : null}
            <button type="button" onClick={onGotIt} style={{ border: 'none', borderRadius: 999, background: '#4cb4f5', color: '#fff', fontWeight: 800, fontSize: 13.5, padding: '6px 16px', cursor: 'pointer' }}>
              {tour ? (last ? 'Done' : 'Next') : 'Got it'}
            </button>
          </div>
        </div>
      </div>
      <style>{'@keyframes gmpTipIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}.gmp-tip-bubble{animation:gmpTipIn .25s ease-out}.gmp-tip-ring{animation:gmpTipIn .25s ease-out}'}</style>
    </>
  );
}

function WelcomeCard({ onVideo, onTips, onNoThanks }: { onVideo: () => void; onTips: () => void; onNoThanks: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(9,20,34,0.55)', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)', zIndex: 3002, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: '16px 16px calc(16px + env(safe-area-inset-bottom))' }}>
      <div role="dialog" aria-label="Welcome" style={{ width: 'min(420px, 100%)', background: '#fff', borderRadius: 22, boxShadow: '0 24px 60px rgba(9,34,51,0.35)', overflow: 'hidden' }}>
        <div style={{ background: 'linear-gradient(135deg, #173b63 0%, #2f5f96 100%)', color: '#fff', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src="/gmp-circle.png" alt="" width={40} height={44} style={{ display: 'block', flexShrink: 0, width: 40, height: 44 }} />
          <div style={{ minWidth: 0, whiteSpace: 'nowrap', fontSize: 21, fontWeight: 900, lineHeight: 1.2 }}>Welcome to GMP!</div>
        </div>
        <div style={{ padding: 16, display: 'grid', gap: 10 }}>
          <button type="button" onClick={onVideo} style={{ border: 'none', borderRadius: 14, padding: '13px 16px', background: '#173b63', color: '#fff', fontWeight: 800, fontSize: 15.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <PlayCircle size={19} /> Watch the how-to video
          </button>
          <button type="button" onClick={onTips} style={{ border: '1px solid #cfdbe7', borderRadius: 14, padding: '12px 16px', background: '#fff', color: '#173b63', fontWeight: 800, fontSize: 15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Sparkles size={17} /> Show me quick tips as I go
          </button>
          <div style={{ fontSize: 12.5, color: '#6b7b88', textAlign: 'center', lineHeight: 1.4 }}>
            Tips are small pop-ups the first time you see each feature.{' '}
            <button type="button" onClick={onNoThanks} style={{ background: 'none', border: 'none', padding: 0, color: '#2f5f96', fontWeight: 800, fontSize: 12.5, cursor: 'pointer' }}>
              No thanks
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// For a spot rendered outside a component that can call useTip (e.g. the tab bar, which sits in
// the same component as the TipsProvider): wraps it in a span the tip can point at.
export function TipSpot({ id, when = true, style, children }: { id: TipId; when?: boolean; style?: CSSProperties; children: ReactNode }) {
  const ref = useTip<HTMLSpanElement>(id, when);
  return <span ref={ref} style={{ display: 'inline-flex', flex: '0 0 auto', ...style }}>{children}</span>;
}
