'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

// Step 2 of Forgot Password: "Check your inbox", with the 6-digit code from the reset email.
// A right code is traded for a reset token, which unlocks the new-password step.
export function ResetCodeStep({ email, onBack, onVerified }: { email: string; onBack: () => void; onVerified: (token: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [focused, setFocused] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const inputRef = useRef<HTMLInputElement>(null);
  // The Mail app can be opened straight from an iPhone or iPad.
  const [canOpenMail] = useState(() => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent));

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

  return (
    <div style={{ display: 'grid' }}>
      <style>{'@keyframes gmpCaret{0%,49%{opacity:1}50%,100%{opacity:0}}'}</style>
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        style={{ width: 40, height: 40, borderRadius: '50%', border: '1px solid #d7e0e8', background: '#f4f7fa', color: '#173b63', display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}
      >
        <ArrowLeft size={20} />
      </button>

      <div style={{ marginTop: 18, fontSize: 28, fontWeight: 900, color: '#0f1720', letterSpacing: '-0.02em', lineHeight: 1.1 }}>Check your inbox</div>
      <div style={{ marginTop: 10, fontSize: 15, color: '#5b6b79', lineHeight: 1.5 }}>
        We just sent an email to <b style={{ color: '#0f1720', overflowWrap: 'anywhere' }}>{email}</b>. Tap the link inside or enter the code below.
      </div>
      <div style={{ marginTop: 12, fontSize: 15, color: '#5b6b79', lineHeight: 1.5 }}>
        Didn’t get the email? Check your spam or <button type="button" onClick={onBack} style={link}>try another address.</button>
      </div>

      <label htmlFor="reset-code" style={{ position: 'relative', display: 'block', marginTop: 22, cursor: 'text' }}>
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
                  borderRadius: 12,
                  border: `2px solid ${borderColor}`,
                  background: digit ? '#f4f8fc' : '#ffffff',
                  boxShadow: isActive ? '0 0 0 4px rgba(47,95,150,0.15)' : 'none',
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

      {canOpenMail ? (
        <button
          type="button"
          onClick={() => { window.location.href = 'message://'; }}
          style={{ marginTop: 10, width: '100%', border: 'none', borderRadius: 14, padding: '14px 16px', background: 'linear-gradient(135deg, #315f95 0%, #284f7d 100%)', color: '#fff', fontSize: 16, fontWeight: 900, cursor: 'pointer' }}
        >
          Open email app
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => void resend()}
        disabled={resendIn > 0}
        style={{ marginTop: 10, width: '100%', border: '1.5px solid #d7e0e8', borderRadius: 14, padding: '13px 16px', background: '#fff', color: resendIn > 0 ? '#8a99a6' : '#173b63', fontSize: 15, fontWeight: 800, cursor: resendIn > 0 ? 'default' : 'pointer' }}
      >
        {resendIn > 0 ? `Resend email in ${resendIn}s` : 'Resend email'}
      </button>
    </div>
  );
}
