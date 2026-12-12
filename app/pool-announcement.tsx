'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check, Megaphone } from 'lucide-react';
import { Modal, primaryButton, useModalAccent } from './venmo-ui';
import type { PoolAnnouncement } from './lib/pool-store-shared';

// Pool Announcement: a commissioner's short update to everyone in the league, any time (a weather
// delay, a payout change, "Venmo me by Friday"). Members with the app and notifications on get it
// as a notification; every member also sees it as a pop-up the next time they open the app, and
// the commissioner sees how many have. A few a week at most, so members don't tune them out.

type Status = {
  memberCount: number;
  limit: number;
  left: number;
  nextAt: string | null;
  recent: { id: string; title: string; body: string; sentAt: string; recipients: number; seen: number }[];
};

const field = { width: '100%', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #d7e0e8', padding: '10px 12px', fontSize: 16, color: '#0f1720', background: '#fff', fontFamily: 'inherit' } as const;
const label = { fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', color: '#5b6b79' } as const;

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function PoolAnnouncementModal({ showLogo, headerBg, logo, onClose }: { leagueName?: string; showLogo: boolean; headerBg?: string; logo?: ReactNode; onClose: () => void }) {
  const accent = useModalAccent();
  const [status, setStatus] = useState<Status | null>(null);
  const [title, setTitle] = useState("Commissioner Announcement");
  const [body, setBody] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    void fetch('/api/commissioner/announcement', { cache: 'no-store' })
      .then(async (res) => {
        const payload = (await res.json().catch(() => ({}))) as Status & { error?: string };
        if (!res.ok) throw new Error(payload.error ?? 'Unable to load.');
        setStatus(payload);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/commissioner/announcement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body }) });
      const payload = (await res.json().catch(() => ({}))) as Status & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? 'Unable to send.');
      setStatus(payload);
      setBody('');
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const canSend = !!status && status.left > 0 && status.memberCount > 0 && title.trim().length > 0 && body.trim().length > 0 && !busy;
  const n = status?.memberCount ?? 0;

  return (
    <Modal title="Pool Announcement" showLogo={showLogo} headerBg={headerBg} logo={logo} onClose={onClose} compact>
      <div style={{ fontSize: 13.5, color: '#3d4b58', lineHeight: 1.45 }}>
        A quick update for everyone in your pool. It goes out as an app notification, and pops up the next time each member opens the app.
      </div>
      {sent ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f4fbf7', border: '1px solid #cfe9db', borderRadius: 12, padding: '10px 12px', fontSize: 13.5, color: '#14532d', fontWeight: 700 }}>
          <Check size={18} color="#1f7a4a" strokeWidth={2.6} /> Sent to {n} {n === 1 ? 'member' : 'members'}.
        </div>
      ) : null}
      <label style={{ display: 'grid', gap: 5 }}>
        <span style={label}>TITLE</span>
        <input value={title} maxLength={60} onChange={(e) => { setTitle(e.target.value); setConfirming(false); }} style={field} />
      </label>
      <label style={{ display: 'grid', gap: 5 }}>
        <span style={{ ...label, display: 'flex', justifyContent: 'space-between' }}>
          <span>MESSAGE</span>
          <span style={{ letterSpacing: 0, fontWeight: 700, color: body.length > 360 ? '#b45309' : '#8a99a6' }}>{body.length}/400</span>
        </span>
        <textarea
          value={body}
          maxLength={400}
          rows={4}
          placeholder="e.g. Thursday's round is delayed by weather. Picks now lock at 10:40 AM."
          onChange={(e) => { setBody(e.target.value); setConfirming(false); }}
          style={{ ...field, resize: 'none', lineHeight: 1.45 }}
        />
      </label>
      {error ? <div style={{ fontSize: 13, color: '#a61b1b' }}>{error}</div> : null}
      <button
        type="button"
        disabled={!canSend}
        onClick={() => (confirming ? void send() : setConfirming(true))}
        style={{ ...primaryButton(!canSend, accent), ...(confirming ? { background: '#1f7a4a' } : {}), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <Megaphone size={17} />
        {busy ? 'Sending…' : confirming ? `Tap again to send to ${n}` : `Send to ${n} ${n === 1 ? 'member' : 'members'}`}
      </button>
      {status ? (
        <div style={{ fontSize: 12, color: status.left ? '#6b7b88' : '#b45309', textAlign: 'center', marginTop: -4 }}>
          {status.left
            ? `${status.left} of ${status.limit} left this week, so members don't tune them out.`
            : `That's ${status.limit} this week. You can send another ${status.nextAt ? when(status.nextAt) : 'in a few days'}.`}
        </div>
      ) : null}
      {status?.recent.length ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <span style={label}>RECENT</span>
          {status.recent.map((a) => (
            <div key={a.id} style={{ border: '1px solid #e2e9ef', borderRadius: 12, padding: '9px 12px', display: 'grid', gap: 3 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.title}</div>
                <div style={{ fontSize: 12, color: '#1f7a4a', fontWeight: 700, flexShrink: 0 }}>{`Seen by ${a.seen} of ${a.recipients}`}</div>
              </div>
              <div style={{ fontSize: 13, color: '#3d4b58', lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>{a.body}</div>
              <div style={{ fontSize: 11.5, color: '#8a99a6' }}>{when(a.sentAt)}</div>
            </div>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}

// Members: the commissioner's announcement, once, the next time they open the app.
export function AnnouncementPopup({ announcement, onSeen }: { announcement: PoolAnnouncement | null | undefined; onSeen: () => void }) {
  const [closed, setClosed] = useState<string | null>(null);
  if (!announcement || closed === announcement.id) return null;
  const close = () => {
    setClosed(announcement.id);
    void fetch('/api/announcement-seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: announcement.id }) }).catch(() => {});
    onSeen();
  };
  return (
    <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 1045, background: 'rgba(9,22,38,0.55)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-label="Announcement" onClick={(e) => e.stopPropagation()} style={{ width: 'min(400px, 100%)', background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 24px 60px rgba(9,34,51,0.4)' }}>
        <div style={{ background: 'linear-gradient(135deg, #173b63 0%, #2f5f96 100%)', color: '#fff', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Megaphone size={20} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.8)' }}>{announcement.fromName ? `FROM ${announcement.fromName.toUpperCase()}` : 'FROM YOUR COMMISSIONER'}</div>
            <div style={{ fontSize: 17, fontWeight: 900 }}>{announcement.title}</div>
          </div>
        </div>
        <div style={{ padding: '16px 18px', fontSize: 15, color: '#1d2a36', lineHeight: 1.5, whiteSpace: 'pre-wrap', maxHeight: '50svh', overflowY: 'auto' }}>{announcement.body}</div>
        <div style={{ padding: '0 18px 16px' }}>
          <button type="button" onClick={close} style={{ ...primaryButton(), width: '100%' }}>Got it</button>
        </div>
      </div>
    </div>
  );
}
