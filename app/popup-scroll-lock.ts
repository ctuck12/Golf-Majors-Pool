'use client';

import { useEffect } from 'react';

// While any pop-up covers the screen, the page behind it can't scroll. A pop-up here is any element
// fixed over (nearly) the whole screen with a dimmed or blurred backdrop: the roster, scorecard,
// player, Leagues, Pay Winners, video and other pop-ups all are, so new ones are covered without
// wiring each one up. Scrolling inside the pop-up still works. Uses the iPhone-safe lock: the page
// is pinned in place (position: fixed at its current scroll) and put back where it was on close.
function popupOpen() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  for (const el of document.querySelectorAll<HTMLElement>('body [style*="position: fixed"]')) {
    const r = el.getBoundingClientRect();
    if (r.width < vw * 0.9 || r.height < vh * 0.9 || r.left > 4 || r.top > 4) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') continue;
    const bg = cs.backgroundColor;
    const dimmed = bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg);
    const blurred = cs.backdropFilter && cs.backdropFilter !== 'none';
    if (dimmed || blurred) return true;
  }
  return false;
}

// Signing out from inside a pop-up (deleting a league or account) must land at the top of the
// sign-in screen, not wherever the page was when the pop-up opened. This tells the lock to put
// the page at the top when the pop-up closes, instead of back where it was.
let topOnUnlock = 0;
export function scrollTopAfterPopups() {
  topOnUnlock = Date.now() + 1500;
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' }));
}
const restoreY = (savedY: number) => (Date.now() < topOnUnlock ? 0 : savedY);

export function usePopupScrollLock() {
  useEffect(() => {
    let locked = false;
    let savedY = 0;
    let frame = 0;
    const body = document.body;
    const apply = () => {
      frame = 0;
      const open = popupOpen();
      if (open === locked) return;
      locked = open;
      if (open) {
        savedY = window.scrollY;
        body.style.position = 'fixed';
        body.style.top = `-${savedY}px`;
        body.style.left = '0';
        body.style.right = '0';
        body.style.width = '100%';
        body.style.overflow = 'hidden';
      } else {
        body.style.position = '';
        body.style.top = '';
        body.style.left = '';
        body.style.right = '';
        body.style.width = '';
        body.style.overflow = '';
        window.scrollTo(0, restoreY(savedY));
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    schedule();
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (locked) {
        locked = false;
        body.style.position = body.style.top = body.style.left = body.style.right = body.style.width = body.style.overflow = '';
        window.scrollTo(0, restoreY(savedY));
      }
    };
  }, []);
}
