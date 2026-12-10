'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

// The app's "Are you sure?" pop-up, styled like the other pop-ups: a navy header with an icon and
// the question, the details, then Cancel and the action. `danger` makes the icon and the action
// red (deleting, leaving). Drawn over everything, pop-ups included.
export function ConfirmPopup({
  title,
  message,
  confirmLabel,
  busyLabel,
  busy = false,
  danger = false,
  icon,
  error,
  extra,
  hideCancel = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  danger?: boolean;
  // The header icon; a warning triangle by default.
  icon?: ReactNode;
  error?: string;
  // Extra controls under the message (e.g. an "Also delete…" checkbox).
  extra?: ReactNode;
  // A notice with just the one button (OK).
  hideCancel?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      // Tapping outside closes just this pop-up, not a panel it was opened from.
      onClick={(e) => { e.stopPropagation(); if (!busy) onCancel(); }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(9,20,34,0.62)', backdropFilter: 'blur(7px)', WebkitBackdropFilter: 'blur(7px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 4000 }}
    >
      <div
        role="alertdialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(380px, calc(100vw - 32px))', background: '#fff', borderRadius: 22, border: '1px solid rgba(23, 59, 99, 0.10)', boxShadow: '0 24px 60px rgba(9,34,51,0.32), 0 4px 14px rgba(9,34,51,0.10)', overflow: 'hidden', animation: 'gmpConfirmIn .18s ease-out' }}
      >
        <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #10294a 0%, #173b63 45%, #2f5f96 100%)', color: '#fff', padding: '14px 14px 14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ position: 'absolute', right: -40, top: -50, width: 150, height: 150, borderRadius: '50%', background: 'radial-gradient(circle, rgba(90,190,255,0.28) 0%, rgba(90,190,255,0) 70%)', pointerEvents: 'none' }} />
          <div
            style={{
              position: 'relative', width: 40, height: 40, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center',
              background: danger ? 'linear-gradient(135deg, #f0625a 0%, #b42318 100%)' : 'linear-gradient(135deg, #5abeff 0%, #2f7fd0 100%)',
              border: '2px solid rgba(255,255,255,0.55)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)',
            }}
          >
            {icon ?? <AlertTriangle size={19} />}
          </div>
          <div style={{ position: 'relative', flex: 1, minWidth: 0, fontSize: 17, fontWeight: 900, lineHeight: 1.2 }}>{title}</div>
          <button type="button" disabled={busy} onClick={onCancel} aria-label="Close" style={{ position: 'relative', background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: 999, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>
        <div style={{ padding: 16, display: 'grid', gap: 14 }}>
          {message ? <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.55 }}>{message}</div> : null}
          {extra}
          {error ? <div style={{ fontSize: 13, color: '#a61b1b', lineHeight: 1.45, background: '#fdf0ef', borderRadius: 10, padding: '8px 10px' }}>{error}</div> : null}
          <div style={{ display: 'flex', gap: 10 }}>
            {hideCancel ? null : (
              <button type="button" disabled={busy} onClick={onCancel} style={{ flex: 1, padding: '12px 0', borderRadius: 14, border: '1px solid #d7e0e8', background: '#fff', fontWeight: 800, fontSize: 14.5, cursor: 'pointer', color: '#173b63' }}>
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              style={{ flex: 1, padding: '12px 0', borderRadius: 14, border: 'none', background: danger ? '#b42318' : 'linear-gradient(135deg, #173b63 0%, #2f5f96 100%)', color: '#fff', fontWeight: 800, fontSize: 14.5, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1, boxShadow: danger ? '0 6px 14px rgba(180,35,24,0.25)' : '0 6px 14px rgba(23,59,99,0.22)' }}
            >
              {busy && busyLabel ? busyLabel : confirmLabel}
            </button>
          </div>
        </div>
      </div>
      <style>{'@keyframes gmpConfirmIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}'}</style>
    </div>,
    document.body,
  );
}
