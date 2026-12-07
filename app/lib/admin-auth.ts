import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { getSessionContext, isAppAdmin, SESSION_COOKIE_NAME } from './pool-store';

// Gate for the admin / debug / probe endpoints. Allowed when the caller presents
// `Authorization: Bearer <CRON_SECRET>` (scripts, curl) or is signed in as the app admin
// (hitting the URL in a browser). Returns a 401 response to send back, or null when allowed.
export async function requireAdminRequest(request: Request): Promise<Response | null> {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get('authorization') === `Bearer ${cronSecret}`) {
    return null;
  }

  const cookieStore = await cookies();
  // A session lookup that fails (e.g. user-data tables not created yet) just means "not signed in".
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value).catch(() => null);
  if (isAppAdmin(session?.user)) {
    return null;
  }

  return Response.json({ error: 'Not authorized.' }, { status: 401 });
}

// True when the request carries `Authorization: Bearer <SUPPORT_LOOKUP_TOKEN>`, the support agent's
// key. It opens only the /api/admin/support endpoints (lookup and the safe self-serve actions).
export function hasSupportToken(request: Request) {
  const expected = process.env.SUPPORT_LOOKUP_TOKEN;
  const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!expected || expected.length < 16 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Gate for the support endpoints: the support agent's key, or the app admin (as above).
// Returns who is asking (for the support_actions log), or a 401 response to send back.
export async function requireSupportRequest(
  request: Request,
): Promise<{ actor: 'support-agent' | 'admin'; denied: null } | { actor: null; denied: Response }> {
  if (hasSupportToken(request)) return { actor: 'support-agent', denied: null };
  const denied = await requireAdminRequest(request);
  return denied ? { actor: null, denied } : { actor: 'admin', denied: null };
}
