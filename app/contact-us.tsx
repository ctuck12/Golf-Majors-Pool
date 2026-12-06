// "Contact us" entry points: the account menu and the Commissioner Hub.
// Every one opens the user's mail app addressed to support (mailto works on the web and in the iPhone app).
export const SUPPORT_EMAIL = 'support@golfmajorspool.com';
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Golf Majors Pool help')}`;
