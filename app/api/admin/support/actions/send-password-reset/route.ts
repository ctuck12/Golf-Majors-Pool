import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, thread? }: emails the usual "Forgot password" code and link to the account's
// own sign-in email (never anywhere else). Support agent key or app admin only; see app/lib/support-actions.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'send-password-reset');
}
