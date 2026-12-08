'use client';

import type { ReactNode } from 'react';
import { Eye, EyeOff, KeyRound, Mail, Phone, UserPlus, UserRound, Wallet, X } from 'lucide-react';
import { formatPhoneInput } from '../lib/phone';
import type { PoolPage } from '../pool-page-state';

// The commissioner's "Add a member" popup: makes an account for someone and puts them in this
// league, so the commissioner can enter picks for people who won't sign up themselves.
export function AddMemberModal({ p }: { p: PoolPage }) {
  const {
    pool,
    showAddMemberForm,
    setShowAddMemberForm,
    memberCreateForm,
    setMemberCreateForm,
    showMemberPassword,
    setShowMemberPassword,
    handleCreateMember,
    commissionerBusy,
    commissionerError,
  } = p;
  if (!showAddMemberForm) return null;
  const venmoOn = pool?.venmoEnabled !== false;
  const set = (key: keyof typeof memberCreateForm, value: string) => setMemberCreateForm({ ...memberCreateForm, [key]: value });
  const ready = memberCreateForm.displayName.trim() && memberCreateForm.email.trim() && memberCreateForm.password;
  const close = () => setShowAddMemberForm(false);

  return (
    <div
      onClick={close}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(9,20,34,0.62)',
        backdropFilter: 'blur(7px)',
        WebkitBackdropFilter: 'blur(7px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 60,
      }}
    >
      <form
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !commissionerBusy) void handleCreateMember();
        }}
        style={{
          width: 'min(460px, 100%)',
          maxHeight: 'calc(100dvh - 32px)',
          overflowY: 'auto',
          background: '#f6f8fb',
          borderRadius: 24,
          boxShadow: '0 28px 70px rgba(9, 34, 51, 0.35)',
        }}
      >
        <div style={{ position: 'relative', overflow: 'hidden', padding: '20px 18px 18px', background: 'linear-gradient(135deg, #0f2a4a 0%, #1f4f82 100%)', color: '#fff', borderRadius: '24px 24px 0 0' }}>
          <div style={{ position: 'absolute', right: -40, top: -50, width: 160, height: 160, borderRadius: '50%', background: 'radial-gradient(circle, rgba(90,190,255,0.3) 0%, rgba(90,190,255,0) 70%)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 13 }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #5abeff 0%, #2f7fd0 100%)', border: '2px solid rgba(255,255,255,0.55)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }}>
              <UserPlus size={24} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.65)' }}>
                {pool?.name ?? 'Your league'}
              </div>
              <div style={{ marginTop: 2, fontSize: 20, fontWeight: 900, lineHeight: 1.15 }}>Add a member</div>
              <div style={{ marginTop: 3, fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.35 }}>Make their account so you can enter their picks.</div>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              style={{ width: 38, height: 38, flexShrink: 0, alignSelf: 'flex-start', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.12)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ padding: 14, display: 'grid', gap: 14 }}>
          <Section label="Sign-in">
            <Field icon={<UserRound size={18} />} label="Name">
              <input value={memberCreateForm.displayName} onChange={(e) => set('displayName', e.target.value)} placeholder="Jane Smith" autoComplete="off" style={inputStyle} />
            </Field>
            <Field icon={<Mail size={18} />} label="Email">
              <input type="email" value={memberCreateForm.email} onChange={(e) => set('email', e.target.value)} placeholder="jane@example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" style={inputStyle} />
            </Field>
            <Field
              icon={<KeyRound size={18} />}
              label="Password"
              end={
                <button
                  type="button"
                  aria-label={showMemberPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowMemberPassword((v) => !v)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: '#6b7b88', display: 'flex' }}
                >
                  {showMemberPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              }
            >
              <input type={showMemberPassword ? 'text' : 'password'} value={memberCreateForm.password} onChange={(e) => set('password', e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" style={inputStyle} />
            </Field>
          </Section>
          <div style={{ margin: '-6px 4px 0', fontSize: 12.5, color: '#607282', lineHeight: 1.45 }}>
            Share the email and password with them so they can sign in. They can change the password later.
          </div>

          <Section label="Optional">
            <Field icon={<Phone size={18} />} label="Mobile">
              <input type="tel" inputMode="tel" value={memberCreateForm.phone} onChange={(e) => set('phone', formatPhoneInput(e.target.value))} placeholder="(555) 123-4567" autoComplete="off" style={inputStyle} />
            </Field>
            {venmoOn ? (
              <Field icon={<Wallet size={18} />} label="Venmo" prefix="@">
                <input value={memberCreateForm.venmo.replace(/^@+/, '')} onChange={(e) => set('venmo', e.target.value)} placeholder="Jane-Smith-12" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" style={inputStyle} />
              </Field>
            ) : null}
          </Section>
          <div style={{ margin: '-6px 4px 0', fontSize: 12.5, color: '#607282', lineHeight: 1.45 }}>
            {venmoOn
              ? 'Their mobile number is for the group text. Their Venmo is where you send winnings.'
              : 'Their mobile number is for the group text.'}
          </div>

          {commissionerError ? (
            <div role="alert" style={{ borderRadius: 14, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', fontSize: 13.5, fontWeight: 700 }}>{commissionerError}</div>
          ) : null}

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={close} style={{ flex: 1, border: '1px solid #d7e0e8', borderRadius: 14, background: '#fff', padding: '13px 16px', fontWeight: 800, fontSize: 15, color: '#0f1720', cursor: 'pointer' }}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={!ready || commissionerBusy}
              style={{
                flex: 2,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                border: 'none',
                borderRadius: 14,
                padding: '13px 16px',
                background: 'linear-gradient(135deg, #1f4f82 0%, #0f2a4a 100%)',
                color: '#fff',
                fontWeight: 900,
                fontSize: 15,
                opacity: !ready || commissionerBusy ? 0.5 : 1,
                cursor: commissionerBusy ? 'wait' : ready ? 'pointer' : 'not-allowed',
                boxShadow: '0 8px 18px rgba(15,42,74,0.28)',
              }}
            >
              <UserPlus size={18} /> {commissionerBusy ? 'Adding…' : 'Add member'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

const inputStyle = {
  flex: 1,
  minWidth: 0,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  fontSize: 16,
  color: '#0f1720',
  padding: '2px 0',
} as const;

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ margin: '0 4px 7px', fontSize: 11.5, fontWeight: 900, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6b7b88' }}>{label}</div>
      <div className="add-member-fields" style={{ background: '#fff', border: '1px solid #e3e9ef', borderRadius: 18, overflow: 'hidden', boxShadow: '0 2px 8px rgba(15,42,74,0.05)' }}>
        <style>{'.add-member-fields > label + label { border-top: 1px solid #eef2f6; } .add-member-fields > label:focus-within { background: #f4f9ff; }'}</style>
        {children}
      </div>
    </div>
  );
}

function Field({ icon, label, prefix, end, children }: { icon: ReactNode; label: string; prefix?: string; end?: ReactNode; children: ReactNode }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: 'text' }}>
      <span style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 11, display: 'grid', placeItems: 'center', background: '#eaf2fb', color: '#1f4f82' }}>{icon}</span>
      <span style={{ flex: 1, minWidth: 0, display: 'grid' }}>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#6b7b88', padding: '1px 0 2px' }}>{label}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {prefix ? <span style={{ fontSize: 16, fontWeight: 800, color: '#607282' }}>{prefix}</span> : null}
          {children}
        </span>
      </span>
      {end}
    </label>
  );
}
