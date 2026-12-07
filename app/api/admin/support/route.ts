import { timingSafeEqual } from 'node:crypto';
import { requireAdminRequest } from '../../../lib/admin-auth';
import { lookupSupport } from '../../../lib/support-ref';

export const dynamic = 'force-dynamic';

// Support lookup for the support agent: GET ?ref=GMP-7KQ2X9 (the code at the bottom of a
// "Contact us" email) or ?email=<sign-in email>. Returns the account, its leagues with this
// season's picks and entry fees, and what they were on when they tapped Contact us.
// Allowed with `Authorization: Bearer <SUPPORT_LOOKUP_TOKEN>` (the support agent's key, which
// opens nothing else) or for the app admin (signed in, or CRON_SECRET).
function hasSupportToken(request: Request) {
  const expected = process.env.SUPPORT_LOOKUP_TOKEN;
  const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!expected || expected.length < 16 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!hasSupportToken(request)) {
    const denied = await requireAdminRequest(request);
    if (denied) return denied;
  }
  const url = new URL(request.url);
  const ref = url.searchParams.get('ref');
  const email = url.searchParams.get('email');
  if (!ref && !email) return Response.json({ error: 'Pass ?ref= or ?email=.' }, { status: 400 });
  try {
    const result = await lookupSupport({ ref, email });
    if (!result) return Response.json({ error: 'No account found.' }, { status: 404 });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Lookup failed.' }, { status: 500 });
  }
}
