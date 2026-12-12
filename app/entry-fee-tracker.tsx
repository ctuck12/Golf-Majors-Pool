'use client';

import { useContext, useState, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import { formatMoney } from './lib/venmo';
import { ErrorText, Modal, openVenmoAccount, VenmoFallbackNotice } from './venmo-ui';
import { VenmoMark } from './venmo-mark';
import type { TournamentId } from './lib/pool-store-shared';
import { FounderLeagueContext, TournamentNameInline } from './tournament-wordmark';

// Commissioner tool: who has paid this tournament's entry fee. Only members who've submitted picks
// are listed. In a Venmo league, Venmo opens for members when they submit (and they show as "Sent
// on Venmo"); the commissioner checks it came through and marks them paid. Members without Venmo
// are flagged so the commissioner knows to collect from them directly.

type Status = 'reported' | 'confirmed' | null;
type Member = { id: string; name: string; hasVenmo?: boolean };

async function send<T>(url: string, method: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(payload.error ?? 'Something went wrong. Please try again.');
  return payload;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

const dot = (color: string): CSSProperties => ({ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 });

export function EntryFeeTracker<P>({
  tournamentId,
  tournamentLabel,
  fee,
  members,
  commissionerId,
  entrants,
  payments,
  methods,
  onPool,
  onOpenEntryFees,
  usesVenmo = false,
  onClose,
}: {
  tournamentId: TournamentId;
  tournamentLabel: string;
  fee: number;
  members: Member[];
  commissionerId: string;
  entrants: string[];
  payments: Record<string, 'reported' | 'confirmed'>;
  // How each member says they paid ("Zelle"), when they told us.
  methods?: Record<string, string>;
  onPool: (pool: P) => void;
  onOpenEntryFees: () => void;
  // The league collects through Venmo: offer a button to open the commissioner's Venmo.
  usesVenmo?: boolean;
  onClose: () => void;
}) {
  const founderLeague = useContext(FounderLeagueContext);
  const [venmoFallback, setVenmoFallback] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const entered = new Set(entrants);
  const statusOf = (id: string): Status => payments[id] ?? null;
  // Who needs a look first: unpaid without Venmo, unpaid, says paid, then paid.
  const rank = (m: Member) => {
    const status = statusOf(m.id);
    if (status === 'confirmed') return 3;
    if (status === 'reported') return 2;
    return usesVenmo && !m.hasVenmo ? 0 : 1;
  };
  // The commissioner collects the money, so they're not on the list.
  const rows = members
    .filter((m) => entered.has(m.id) && m.id !== commissionerId)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  const setStatus = async (userId: string, status: Status) => {
    setBusy(userId);
    setError('');
    try {
      const payload = await send<{ pool: P }>('/api/commissioner/entry-payments', 'PATCH', { tournamentId, userId, status });
      onPool(payload.pool);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save.');
    } finally {
      setBusy('');
    }
  };

  if (fee <= 0) {
    return (
      <Modal title="Entry Fee Tracker" onClose={onClose}>
        <div style={{ fontSize: 14, color: '#3d4b58', lineHeight: 1.5 }}>
          There&apos;s no entry fee set for {tournamentLabel}.{' '}
          <button type="button" onClick={onOpenEntryFees} style={{ background: 'none', border: 'none', padding: 0, color: '#2f5f96', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Set entry fees</button>
        </div>
      </Modal>
    );
  }

  const statusLine = (m: Member): [string, string] => {
    const status = statusOf(m.id);
    const method = methods?.[m.id];
    if (status === 'confirmed') return [method ? `Paid · ${method}` : 'Paid', '#1f7a46'];
    if (status === 'reported') {
      if (!method || method === 'Venmo') return ['Sent on Venmo', '#2f5f96'];
      return [`Says paid · ${method}`, '#2f5f96'];
    }
    if (usesVenmo && !m.hasVenmo) return ['No Venmo · collect', '#b45309'];
    return ['Not paid yet', '#b45309'];
  };

  return (
    <Modal
      title="Entry Fees"
      subtitle={founderLeague ? `${tournamentLabel} · ${formatMoney(fee)} entry` : <><span style={{ fontSize: 15 }}><TournamentNameInline id={tournamentId} fallback={tournamentLabel} white noThe /></span> · {formatMoney(fee)} entry</>}
      onClose={onClose}
    >
      {usesVenmo ? (
        <>
          <button
            type="button"
            onClick={() => openVenmoAccount(setVenmoFallback)}
            style={{ width: '100%', border: 'none', borderRadius: 14, padding: '13px 14px', background: '#008CFF', color: '#fff', fontSize: 15, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 8px 18px rgba(0,140,255,0.25)' }}
          >
            Check my <VenmoMark height="0.95em" /> payments
          </button>
          <VenmoFallbackNotice url={venmoFallback} onClose={() => setVenmoFallback(null)} linkText="Check on venmo.com instead" />
        </>
      ) : null}

      {rows.length === 0 ? (
        <div style={{ border: '1px dashed #d7e0e8', borderRadius: 14, padding: '22px 16px', textAlign: 'center', fontSize: 14, color: '#6b7b88', lineHeight: 1.5 }}>
          Members show up here once they submit their picks.
        </div>
      ) : (
        <div style={{ border: '1px solid #e2e9ef', borderRadius: 14, overflow: 'hidden' }}>
          {rows.map((m, i) => {
            const status = statusOf(m.id);
            const paid = status === 'confirmed';
            const [label, color] = statusLine(m);
            return (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px', borderTop: i ? '1px solid #eef2f6' : 'none', background: paid ? '#fbfefc' : '#fff' }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: paid ? '#e3f4ea' : '#eef3f8', color: paid ? '#1f7a46' : '#173b63', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 900, flexShrink: 0 }}>
                  {paid ? <Check size={17} strokeWidth={3} /> : initials(m.name)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f1720', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                  <div style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color }}>
                    <span style={dot(color)} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                  </div>
                </div>
                {paid ? (
                  <button
                    type="button"
                    disabled={busy === m.id}
                    onClick={() => { if (window.confirm(`Mark ${m.name} as not paid?`)) void setStatus(m.id, null); }}
                    style={{ border: 'none', borderRadius: 999, padding: '7px 12px', background: '#e3f4ea', color: '#1f7a46', fontWeight: 800, fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}
                  >
                    <Check size={14} strokeWidth={3} /> Paid
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy === m.id}
                    onClick={() => void setStatus(m.id, 'confirmed')}
                    style={{ border: '1.5px solid #1f8d4e', borderRadius: 999, padding: '6px 12px', background: '#fff', color: '#1f7a46', fontWeight: 800, fontSize: 13, cursor: 'pointer', flexShrink: 0 }}
                  >
                    {busy === m.id ? 'Saving…' : 'Mark paid'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </Modal>
  );
}
