'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

// The app's "Are you sure?" pop-up: a title, a line or two, Cancel and the action. `danger` makes
// the action red (deleting things). Drawn over everything, pop-ups included.
export function ConfirmPopup({
  title,
  message,
  confirmLabel,
  busyLabel,
  busy = false,
  danger = false,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  danger?: boolean;
  error?: string;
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
        style={{ width: 'min(360px, calc(100vw - 32px))', background: '#fff', borderRadius: 18, padding: '26px 24px', boxShadow: '0 24px 60px rgba(0,0,0,0.28)', textAlign: 'center' }}
      >
        <div style={{ fontSize: 17, fontWeight: 800, color: '#0f1720', marginBottom: message ? 10 : 20 }}>{title}</div>
        {message ? <div style={{ fontSize: 13.5, color: '#5b6b79', lineHeight: 1.55, marginBottom: 22 }}>{message}</div> : null}
        {error ? <div style={{ fontSize: 13, color: '#a61b1b', lineHeight: 1.45, marginTop: -10, marginBottom: 16 }}>{error}</div> : null}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" disabled={busy} onClick={onCancel} style={{ flex: 1, padding: '11px 0', borderRadius: 10, border: '1.5px solid #d1dae3', background: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', color: '#374151' }}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            style={{ flex: 1, padding: '11px 0', borderRadius: 10, border: 'none', background: danger ? '#b42318' : '#173b63', color: '#fff', fontWeight: 800, fontSize: 14, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1 }}
          >
            {busy && busyLabel ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
