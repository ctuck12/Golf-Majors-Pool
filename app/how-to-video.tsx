'use client';

import { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';
import { siteFileUrl } from './native-bridge';

// The "How to Play" video at the top of the Details tab: a tap-to-watch card that opens the video
// full screen. The video lives on the website only (public/videos, left out of the app bundle).
const VIDEO = '/videos/how-to-play.mp4';
const POSTER = '/videos/how-to-play-poster.jpg';
const THUMB = '/videos/how-to-play-thumb.jpg';
const LENGTH = '3:16';

export function HowToVideoCard({ isMobile }: { isMobile: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const thumbH = isMobile ? 92 : 112;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: isMobile ? 12 : 16, textAlign: 'left', border: 'none', cursor: 'pointer', borderRadius: 20, padding: isMobile ? 12 : 16, marginBottom: isMobile ? 10 : 16, background: 'linear-gradient(135deg, #0b2340 0%, #173b63 60%, #1f4f82 100%)', boxShadow: '0 18px 40px rgba(9,34,51,0.18), inset 0 1px 0 rgba(255,255,255,0.08)', color: '#fff' }}
      >
        <span style={{ position: 'relative', flexShrink: 0, width: Math.round(thumbH * 9 / 16), height: thumbH, borderRadius: 10, overflow: 'hidden', background: '#0b2340', boxShadow: '0 6px 16px rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.18)' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={siteFileUrl(THUMB)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ width: 30, height: 30, borderRadius: 999, background: 'rgba(233,196,106,0.95)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.35)' }}>
              <Play size={15} fill="#0b2340" color="#0b2340" style={{ marginLeft: 2 }} />
            </span>
          </span>
        </span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: 'block', fontSize: isMobile ? 10 : 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#e9c46a' }}>New here? Start with this</span>
          <span style={{ display: 'block', fontSize: isMobile ? 19 : 22, fontWeight: 900, lineHeight: 1.15, marginTop: 3 }}>Watch the How-To Video</span>
          <span style={{ display: 'block', fontSize: isMobile ? 12 : 14, color: '#c4d6ea', lineHeight: 1.4, marginTop: 4 }}>Picks, scoring, live leaderboards, reports and the hidden features, in {LENGTH}.</span>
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
          <video
            onClick={(e) => e.stopPropagation()}
            src={siteFileUrl(VIDEO)}
            poster={siteFileUrl(POSTER)}
            controls
            autoPlay
            playsInline
            preload="auto"
            style={{ maxWidth: '100%', maxHeight: '100%', aspectRatio: '9 / 16', height: '100%', borderRadius: 14, background: '#0b2340', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}
          />
        </div>
      )}
    </>
  );
}
