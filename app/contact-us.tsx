// "Contact us" entry points: the account menu and the Commissioner Hub.
// Every one opens the user's mail app addressed to support (mailto works on the web and in the iPhone app),
// with the league in the subject so support knows which league it's about.
export const SUPPORT_EMAIL = 'support@golfmajorspool.com';

export function supportMailto(leagueName?: string | null) {
  const subject = leagueName ? `GMP Help: ${leagueName}` : 'GMP Help';
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}
