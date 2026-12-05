'use client';

import { useEffect, useRef, useState } from 'react';
import { MailCheck, X } from 'lucide-react';
import { GmpBadge } from './gmp-badge';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

// Step 2 of Forgot Password: "Check your inbox", with the 6-digit code from the reset email.
// A right code is traded for a reset token, which unlocks the new-password step.
export function ResetCodeStep({ email, onBack, onClose, onVerified }: { email: string; onBack: () => void; onClose: () => void; onVerified: (token: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [focused, setFocused] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const verify = async (value: string) => {
    if (value.length !== CODE_LENGTH || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: value }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) throw new Error(data.error ?? "That code isn't right. Check the email and try again.");
      onVerified(data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setCode('');
    } finally {
      setBusy(false);
      // Keep the keyboard up for another try.
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const resend = async () => {
    setError('');
    setNote('');
    setResendIn(RESEND_SECONDS);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { sent?: boolean; error?: string };
      if (!data.sent) throw new Error(data.error ?? "We couldn't send the email. Please try again.");
      setNote('Sent a new email. Use the newest code.');
      setCode('');
      inputRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send the email. Please try again.");
    }
  };

  const onChange = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(next);
    setError('');
    if (next.length === CODE_LENGTH) void verify(next);
  };

  const active = Math.min(code.length, CODE_LENGTH - 1);
  const link = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#2f5f96', fontWeight: 800, fontSize: 'inherit', fontFamily: 'inherit' } as const;

  const ready = code.length === CODE_LENGTH && !busy;

  return (
    // Fills the Forgot Password card edge to edge (it has 28px of padding).
    <div style={{ margin: -28, display: 'grid' }}>
      <style>{'@keyframes gmpCaret{0%,49%{opacity:1}50%,100%{opacity:0}}'}</style>
      <div style={{ background: 'linear-gradient(135deg, #0f2744 0%, #173b63 55%, #2f5f96 100%)', borderRadius: '20px 20px 0 0', padding: '16px 18px 48px', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Centered between the top of the pop-up and the bottom of the header. */}
        <span style={{ position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)' }}>
          <GmpBadge height={52} />
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{ marginLeft: 'auto', width: 38, height: 38, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.12)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}
        >
          <X size={19} />
        </button>
      </div>
      <div style={{ marginTop: -34, position: 'relative', zIndex: 1, display: 'grid', placeItems: 'center' }}>
        <div style={{ width: 68, height: 68, borderRadius: 22, background: '#fff', border: '1px solid #e2e9ef', boxShadow: '0 12px 28px rgba(15,39,68,0.22)', display: 'grid', placeItems: 'center', color: '#173b63' }}>
          <MailCheck size={32} strokeWidth={2.1} />
        </div>
      </div>

      <div style={{ padding: '14px 24px 24px', display: 'grid', textAlign: 'center' }}>
        <div style={{ fontSize: 26, fontWeight: 900, color: '#0f1720', letterSpacing: '-0.02em' }}>Check your inbox</div>
        <div style={{ marginTop: 8, fontSize: 14.5, color: '#5b6b79', lineHeight: 1.5 }}>
          We sent a 6-digit code and a reset link to
          <div style={{ marginTop: 8, display: 'inline-block', maxWidth: '100%', padding: '5px 12px', borderRadius: 999, background: '#eef4fa', border: '1px solid #d6e3f0', color: '#173b63', fontWeight: 800, overflowWrap: 'anywhere' }}>{email}</div>
        </div>

        <label htmlFor="reset-code" style={{ position: 'relative', display: 'block', marginTop: 20, cursor: 'text' }}>
          <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>6-digit code</span>
          <input
            id="reset-code"
            ref={inputRef}
            value={code}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            autoFocus
            readOnly={busy}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, fontSize: 16, border: 'none', padding: 0, zIndex: 1, caretColor: 'transparent' }}
          />
          <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: `repeat(${CODE_LENGTH}, minmax(0, 1fr))`, gap: 8 }}>
            {Array.from({ length: CODE_LENGTH }, (_, i) => {
              const digit = code[i] ?? '';
              const isActive = focused && i === active && !busy;
              const borderColor = error ? '#d64545' : isActive ? '#2f5f96' : digit ? '#173b63' : '#d7e0e8';
              return (
                <div
                  key={i}
                  style={{
                    height: 56,
                    borderRadius: 14,
                    border: `2px solid ${borderColor}`,
                    background: digit ? '#f4f8fc' : '#f8fafc',
                    boxShadow: isActive ? '0 0 0 4px rgba(47,95,150,0.15)' : 'inset 0 1px 2px rgba(15,39,68,0.06)',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 24,
                    fontWeight: 800,
                    color: '#0f1720',
                    fontVariantNumeric: 'tabular-nums',
                    transition: 'border-color 0.15s, box-shadow 0.15s',
                  }}
                >
                  {digit || (isActive && code.length < CODE_LENGTH ? <span style={{ width: 2, height: 24, background: '#2f5f96', animation: 'gmpCaret 1s step-end infinite' }} /> : null)}
                </div>
              );
            })}
          </div>
        </label>

        <div style={{ minHeight: 20, marginTop: 10, fontSize: 13.5, fontWeight: 600, color: error ? '#c0392b' : '#1f7a4a' }}>
          {busy ? 'Checking…' : error || note}
        </div>

        <button
          type="button"
          onClick={() => void verify(code)}
          disabled={!ready}
          style={{ marginTop: 8, width: '100%', border: 'none', borderRadius: 14, padding: '14px 16px', background: 'linear-gradient(135deg, #315f95 0%, #284f7d 100%)', color: '#fff', fontSize: 16, fontWeight: 900, cursor: ready ? 'pointer' : 'default', opacity: ready || busy ? 1 : 0.45, boxShadow: ready ? '0 10px 22px rgba(40,79,125,0.3)' : 'none' }}
        >
          {busy ? 'Checking…' : 'Continue'}
        </button>
        <button
          type="button"
          onClick={() => void resend()}
          disabled={resendIn > 0}
          style={{ marginTop: 10, width: '100%', border: '1.5px solid #d7e0e8', borderRadius: 14, padding: '13px 16px', background: '#fff', color: resendIn > 0 ? '#8a99a6' : '#173b63', fontSize: 15, fontWeight: 800, cursor: resendIn > 0 ? 'default' : 'pointer' }}
        >
          {resendIn > 0 ? `Resend email in ${resendIn}s` : 'Resend email'}
        </button>

        <div style={{ marginTop: 16, fontSize: 13.5, color: '#6b7b88', lineHeight: 1.5 }}>
          Didn’t get it? Check your spam or <button type="button" onClick={onBack} style={link}>try another address</button>.
        </div>
      </div>
    </div>
  );
}
