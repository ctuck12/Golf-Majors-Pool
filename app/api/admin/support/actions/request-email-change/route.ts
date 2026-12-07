import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, newEmail, thread? }: if no other account uses newEmail, emails a confirm link to
// the CURRENT sign-in email; confirming sends a 6-digit code to the new address, and entering it
// changes the sign-in email. Changes nothing itself. Support agent key or app admin only; see
// app/lib/support-actions.ts and app/lib/support-confirm.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'request-email-change');
}
