'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { siteFileUrl } from './native-bridge';
import { HOW_TO_STOPS } from './how-to-video-timeline';
import { OPEN_HOW_TO_EVENT } from './tips';

// The "How to Play" video at the top of the Details tab: a tap-to-watch card that opens the video
// full screen. The video lives on the website only (public/videos, left out of the app bundle).
// There's a version for each league setup: Venmo on (Submit & Pay opens Venmo) or off, and 1, 2 or
// 3 paid places (the payout bubbles and medals). File: how-to-play[-venmo][-p1|-p2].mp4.
const videoKey = (venmo: boolean, places: number) => `how-to-play${venmo ? '-venmo' : ''}${places < 3 ? `-p${places}` : ''}`;
const POSTER = '/videos/how-to-play-poster.jpg';
const THUMB = '/videos/how-to-play-thumb.jpg';

// Paused-video arrows step through the video's "stops": the start of every slide, plus the screen
// inside a slide that shows where to tap, so the tap marker appears before moving to the next slide.
function stepVideo(v: HTMLVideoElement | null, stops: number[], dir: 1 | -1) {
  if (!v) return;
  const target = stopTarget(stops, v.currentTime, dir);
  if (target === null) return;
  v.pause();
  v.currentTime = target + 0.05;
}
function stopTarget(stops: number[], t: number, dir: 1 | -1): number | null {
  if (dir === 1) {
    const s = stops.find((x) => x > t + 0.15);
    return s === undefined ? null : s;
  }
  for (let i = stops.length - 1; i >= 0; i--) if (stops[i] < t - 0.15) return stops[i];
  return 0;
}

// `gold`: The Open's gold theme, matching the other Details cards.
// `accent`: the top edge color, the same as the other Details cards.
// `venmo`: the league collects entry fees with Venmo. `places`: how many places it pays (1-3).
// `buttonRef`: lets a first-time tip point at the card.
export function HowToVideoCard({ isMobile, gold = false, accent = '#173b63', venmo = false, places = 3, buttonRef }: { isMobile: boolean; gold?: boolean; accent?: string; venmo?: boolean; places?: number; buttonRef?: (el: HTMLButtonElement | null) => void }) {
  const key = videoKey(venmo, Math.min(3, Math.max(1, Math.round(places))));
  const stops = HOW_TO_STOPS[key] ?? [];
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  // The first-visit welcome card's "Watch the how-to" opens the video here.
  useEffect(() => {
    const openVideo = () => { setPaused(false); setOpen(true); };
    window.addEventListener(OPEN_HOW_TO_EVENT, openVideo);
    return () => window.removeEventListener(OPEN_HOW_TO_EVENT, openVideo);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      else if (videoRef.current?.paused && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); stepVideo(videoRef.current, stops, e.key === 'ArrowRight' ? 1 : -1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stops]);
  const thumbH = isMobile ? 84 : 108;
  // The description stays on one line: shrink its font until it fits the card (re-fit on resize).
  const descRef = useRef<HTMLSpanElement>(null);
  const maxDesc = isMobile ? 13 : 15;
  const [descSize, setDescSize] = useState(maxDesc);
  useLayoutEffect(() => {
    const fit = () => {
      const el = descRef.current;
      if (!el) return;
      let size = maxDesc;
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth && size > 8) { size -= 0.5; el.style.fontSize = `${size}px`; }
      setDescSize(size);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [maxDesc]);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => { setPaused(false); setOpen(true); }}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: isMobile ? 12 : 16, textAlign: 'left', cursor: 'pointer', borderRadius: 20, padding: isMobile ? '10px 12px' : '14px 16px', marginBottom: isMobile ? 10 : 16, background: gold ? '#F4BC41' : 'linear-gradient(135deg, #ffffff 0%, #f2f6fb 100%)', border: gold ? '1px solid #e0a92e' : '1px solid #d3dfec', borderTop: `3px solid ${accent}`, boxShadow: gold ? '0 14px 34px rgba(9,34,51,0.12)' : '0 14px 34px rgba(9,34,51,0.10), inset 0 1px 0 #fff', color: '#0f2a4a' }}
      >
        <span style={{ position: 'relative', flexShrink: 0, width: Math.round(thumbH * 9 / 16), height: thumbH, borderRadius: 10, overflow: 'hidden', background: '#0b2340', boxShadow: '0 6px 14px rgba(9,34,51,0.28)', border: '2px solid #173b63' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={siteFileUrl(THUMB)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ width: 30, height: 30, borderRadius: 999, background: 'rgba(233,196,106,0.95)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.35)' }}>
              <Play size={15} fill="#0b2340" color="#0b2340" style={{ marginLeft: 2 }} />
            </span>
          </span>
        </span>
        <span style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
          <span style={{ display: 'block', fontSize: isMobile ? 10 : 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: gold ? '#173b63' : '#b07d1a' }}>New here? Start with this</span>
          <span style={{ display: 'block', fontSize: isMobile ? 19 : 22, fontWeight: 900, lineHeight: 1.15, marginTop: 3, color: '#0f2a4a' }}>Watch the How-To Video</span>
          <span ref={descRef} style={{ display: 'block', fontSize: descSize, color: gold ? '#1f2a37' : '#4b5d70', fontWeight: 500, lineHeight: 1.3, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden' }}>Picks, scoring, live leaderboards, reports and the hidden features</span>
        </span>
      </button>
      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(5,14,26,0.92)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'max(env(safe-area-inset-top), 16px) 16px max(env(safe-area-inset-bottom), 16px)' }}
        >
          <button
            type="button"
            aria-label="Close video"
            onClick={() => setOpen(false)}
            style={{ position: 'absolute', top: 'max(env(safe-area-inset-top), 14px)', right: 14, width: 38, height: 38, borderRadius: 999, border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.12)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 1 }}
          >
            <X size={20} />
          </button>
          <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative', height: '100%', maxWidth: '100%', aspectRatio: '9 / 16' }}>
            <video
              ref={videoRef}
              src={siteFileUrl(`/videos/${key}.mp4`)}
              poster={siteFileUrl(POSTER)}
              controls
              autoPlay
              playsInline
              preload="auto"
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
              style={{ width: '100%', height: '100%', display: 'block', borderRadius: 14, background: '#0b2340', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}
            />
            {paused && ([-1, 1] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                aria-label={dir === 1 ? 'Next slide' : 'Previous slide'}
                onClick={(e) => stepVideo(e.currentTarget.parentElement?.querySelector('video') ?? null, stops, dir)}
                style={{ position: 'absolute', top: '50%', [dir === 1 ? 'right' : 'left']: 8, transform: 'translateY(-50%)', width: 48, height: 48, borderRadius: 999, border: '2px solid rgba(233,196,106,0.9)', background: 'rgba(11,35,64,0.82)', color: '#e9c46a', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 6px 18px rgba(0,0,0,0.45)', zIndex: 2 }}
              >
                {dir === 1 ? <ChevronRight size={28} strokeWidth={2.6} /> : <ChevronLeft size={28} strokeWidth={2.6} />}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
