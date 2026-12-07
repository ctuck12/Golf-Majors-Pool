import { requireSupportRequest } from '../../../lib/admin-auth';
import { lookupSupport } from '../../../lib/support-ref';

export const dynamic = 'force-dynamic';

// Support lookup for the support agent: GET ?ref=GMP-7KQ2X9 (the code at the bottom of a
// "Contact us" email) or ?email=<sign-in email>. Returns the account, its leagues with this
// season's picks and entry fees, its sign-in status, what support already did for it, and what
// they were on when they tapped Contact us.
// Allowed with `Authorization: Bearer <SUPPORT_LOOKUP_TOKEN>` (the support agent's key, which
// opens nothing but /api/admin/support/...) or for the app admin (signed in, or CRON_SECRET).
// The agent's safe fixes live under ./actions/ (see docs/support/AGENT.md).
export async function GET(request: Request) {
  const { denied } = await requireSupportRequest(request);
  if (denied) return denied;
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
