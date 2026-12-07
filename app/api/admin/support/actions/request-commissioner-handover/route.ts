import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, league?, newCommissioner, thread? }: if the account is the league's commissioner
// and newCommissioner (sign-in email or exact name) is a member, emails a confirm link to the
// account's own sign-in email. Hands over nothing itself. Support agent key or app admin only; see
// app/lib/support-actions.ts and app/lib/support-confirm.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'request-commissioner-handover');
}
