// "Contact us" entry points: the account menu, the Commissioner Hub and the page footer.
// Every one opens the user's mail app addressed to support (mailto works on the web and in the iPhone app).
import { ChevronRight, Mail } from 'lucide-react';

export const SUPPORT_EMAIL = 'support@golfmajorspool.com';
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Golf Majors Pool help')}`;

// A tappable row: mail icon, "Contact us", the address underneath.
export function ContactUsRow({ isMobile, title = 'Contact us', subtitle = SUPPORT_EMAIL }: { isMobile: boolean; title?: string; subtitle?: string }) {
  return (
    <a
      href={SUPPORT_MAILTO}
      style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 12, background: '#fff', border: '1px solid #dbe5ef', borderRadius: isMobile ? 12 : 16, padding: isMobile ? '10px 12px' : '12px 14px', color: '#173b63', textDecoration: 'none', boxShadow: '0 6px 18px rgba(23,59,99,0.06)' }}
    >
      <span style={{ width: isMobile ? 32 : 36, height: isMobile ? 32 : 36, borderRadius: 10, background: '#e8f1fb', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <Mail size={isMobile ? 16 : 18} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: isMobile ? 14 : 15, fontWeight: 900 }}>{title}</span>
        <span style={{ display: 'block', marginTop: 1, fontSize: isMobile ? 12 : 13, fontWeight: 600, color: '#5b6b79', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{subtitle}</span>
      </span>
      <ChevronRight size={17} style={{ flexShrink: 0, opacity: 0.6 }} />
    </a>
  );
}

// One quiet line for the bottom of the page, above the Tucker App Studio mark.
export function ContactUsLine({ isMobile }: { isMobile: boolean }) {
  return (
    <div style={{ textAlign: 'center', fontSize: isMobile ? 12.5 : 13.5, color: '#5b6b79', marginBottom: isMobile ? 12 : 14 }}>
      Questions or feedback?{' '}
      <a href={SUPPORT_MAILTO} style={{ color: '#173b63', fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap' }}>{SUPPORT_EMAIL}</a>
    </div>
  );
}
