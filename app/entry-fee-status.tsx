'use client';

import { useState } from 'react';
import { Check, CheckCircle2, Clock, Receipt } from 'lucide-react';
import { formatMoney } from './lib/venmo';
import { PAYMENT_METHODS } from './lib/payment-methods';
import { VenmoMark } from './venmo-mark';
import { useTip } from './tips';

// Under a member's submitted picks: their entry fee, as a small statement card. Paying through
// Submit & Pay, or "I already paid" (which asks how they paid), marks it "pending" until the
// commissioner confirms it.
export function EntryFeeStatus({
  fee,
  status,
  method,
  tournamentName,
  canPayInApp,
  paymentNote,
  onPay,
  onReport,
  compact,
}: {
  fee: number;
  status: 'reported' | 'confirmed' | null;
  method: string | null;
  tournamentName: string;
  canPayInApp: boolean;
  paymentNote: string | null;
  onPay: () => void;
  onReport: (paid: boolean, method?: string | null) => Promise<void>;
  compact: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const paidTip = useTip<HTMLButtonElement>('entry-paid');
  const report = async (paid: boolean, how: string | null = null) => {
    setBusy(true);
    await onReport(paid, how);
    setBusy(false);
    setPicking(false);
    setChoice(null);
  };

  const pill = status === 'confirmed'
    ? { label: 'Paid', bg: '#e3f6ea', fg: '#1f7a46' }
    : status === 'reported'
      ? { label: 'Pending', bg: '#e6eefb', fg: '#2f5f96' }
      : { label: 'Unpaid', bg: '#fdecd2', fg: '#9a5a07' };
  const pad = compact ? 12 : 16;
  const primary = {
    border: 'none', borderRadius: 999, padding: compact ? '9px 16px' : '10px 18px', background: 'linear-gradient(180deg, #1f4f82 0%, #173b63 100%)', color: '#fff',
    fontWeight: 800, fontSize: compact ? 13.5 : 14.5, cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
    boxShadow: '0 8px 18px rgba(23,59,99,0.25), inset 0 1px 0 rgba(255,255,255,0.15)',
  } as const;
  const secondary = {
    border: '1.5px solid #173b63', borderRadius: 999, padding: compact ? '8px 15px' : '9px 17px', background: '#fff', color: '#173b63',
    fontWeight: 800, fontSize: compact ? 13.5 : 14.5, cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
  } as const;

  return (
    <div style={{ width: '100%', boxSizing: 'border-box', borderRadius: 16, overflow: 'hidden', border: '1px solid #d5e0eb', background: '#fff', boxShadow: '0 10px 24px rgba(9,34,51,0.08)', textAlign: 'left' }}>
      {/* Header band: what this is, and where it stands */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: `${compact ? 9 : 11}px ${pad}px`, background: 'linear-gradient(135deg, #0f2a4a 0%, #173b63 100%)', color: '#fff' }}>
        <Receipt size={compact ? 15 : 17} color="#e9c46a" />
        <span style={{ flex: 1, fontSize: compact ? 11 : 12, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Entry Fee</span>
        <span style={{ fontSize: compact ? 11 : 12, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: pill.bg, color: pill.fg }}>{pill.label}</span>
      </div>

      <div style={{ padding: pad, display: 'grid', gap: compact ? 10 : 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontSize: compact ? 26 : 30, fontWeight: 900, color: '#0f2a4a', lineHeight: 1 }}>{formatMoney(fee)}</span>
          <span style={{ fontSize: compact ? 12.5 : 13.5, color: '#5b6b79', lineHeight: 1.35 }}>
            {status === 'confirmed' ? <>{tournamentName} · confirmed by your commissioner</> : <>{tournamentName} · paid to your commissioner</>}
          </span>
        </div>

        {status === 'confirmed' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, padding: '9px 12px', background: '#eef9f2', color: '#1f7a46', fontWeight: 800, fontSize: compact ? 13 : 14 }}>
            <Check size={16} /> You&rsquo;re all paid up{method ? ` (${method})` : ''}.
          </div>
        ) : status === 'reported' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderRadius: 12, padding: '9px 12px', background: '#f1f5fc', color: '#2f5f96', fontSize: compact ? 13 : 14, lineHeight: 1.4 }}>
            <Clock size={16} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>Marked paid{method ? ` with ${method}` : ''}.</b> Waiting for your commissioner to confirm it.
            </span>
            <button type="button" disabled={busy} onClick={() => void report(false)} style={{ border: 'none', background: 'none', padding: 0, color: '#6b7b88', fontWeight: 800, fontSize: compact ? 12.5 : 13.5, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2 }}>Undo</button>
          </div>
        ) : picking ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: compact ? 13.5 : 14.5, fontWeight: 800, color: '#0f2a4a' }}>How did you pay?</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
              {PAYMENT_METHODS.map((m) => {
                const on = choice === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChoice(m)}
                    style={{ borderRadius: 10, padding: compact ? '9px 2px' : '10px 6px', fontSize: compact ? 11.5 : 13, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap', border: on ? '1.5px solid #173b63' : '1px solid #d5e0eb', background: on ? '#173b63' : '#f6f9fc', color: on ? '#fff' : '#173b63', boxShadow: on ? '0 6px 14px rgba(23,59,99,0.22)' : 'none' }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" disabled={!choice || busy} onClick={() => void report(true, choice)} style={{ ...primary, flex: 1, opacity: choice ? 1 : 0.5, cursor: choice ? (busy ? 'wait' : 'pointer') : 'not-allowed' }}>
                <CheckCircle2 size={16} /> Confirm payment
              </button>
              <button type="button" onClick={() => { setPicking(false); setChoice(null); }} style={{ ...secondary, borderColor: '#cfdbe7', color: '#5b6b79' }}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            {!canPayInApp && paymentNote ? (
              <div style={{ borderRadius: 12, padding: '9px 12px', background: '#f6f9fc', border: '1px solid #e3ebf3', fontSize: compact ? 13 : 14, color: '#3d4b58', lineHeight: 1.4 }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#5b6b79', marginBottom: 2 }}>How to pay</div>
                {paymentNote}
              </div>
            ) : null}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {canPayInApp ? (
                <button type="button" onClick={onPay} style={{ ...primary, flex: 1, background: '#008CFF', boxShadow: '0 8px 18px rgba(0,140,255,0.28)' }}>
                  <span>Pay on <VenmoMark height="0.85em" /></span>
                </button>
              ) : null}
              <button ref={paidTip} type="button" disabled={busy} onClick={() => setPicking(true)} style={canPayInApp ? { ...secondary, flex: 1 } : { ...primary, flex: 1 }}>
                <CheckCircle2 size={16} /> I already paid
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
