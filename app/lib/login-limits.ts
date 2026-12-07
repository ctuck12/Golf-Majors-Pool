// Failed sign-ins are limited so passwords can't be guessed: 10 per email, or 30 from one
// network, in 15 minutes. A successful sign-in clears the email's count. Shared by the sign-in
// route and the support tools (which can see, and clear, an account's pause).
export const LOGIN_WINDOW_SECONDS = 15 * 60;
export const LOGIN_MAX_PER_EMAIL = 10;
export const LOGIN_MAX_PER_IP = 30;

export const loginFailEmailKey = (email: string) => `login-fail:${email.trim().toLowerCase()}`;
export const loginFailIpKey = (ip: string) => `login-fail-ip:${ip}`;
