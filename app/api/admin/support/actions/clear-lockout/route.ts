import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, thread? }: lifts the 15-minute sign-in pause on the account (after 10 wrong
// passwords), if there is one. Support agent key or app admin only; see app/lib/support-actions.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'clear-lockout');
}
