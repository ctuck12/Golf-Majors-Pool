import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, thread? }: emails a new 6-digit confirmation code to the account's own sign-in
// email, if it isn't confirmed yet. Support agent key or app admin only; see app/lib/support-actions.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'resend-verification');
}
