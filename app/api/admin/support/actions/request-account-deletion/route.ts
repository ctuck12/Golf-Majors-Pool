import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, thread? }: if the account can be deleted (a commissioner of a league with other
// members must hand over first: outcome must_hand_over), emails a single-use confirm link to the
// account's own sign-in email. Deletes nothing itself. Support agent key or app admin only; see
// app/lib/support-actions.ts and app/lib/support-confirm.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'request-account-deletion');
}
