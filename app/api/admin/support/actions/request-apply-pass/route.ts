import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, league?, purchase?, thread? }: if the account has an unused pass that fits a
// league it runs (outcome choose when several combinations do), emails a confirm link to the
// account's own sign-in email. Applies nothing itself. Support agent key or app admin only; see
// app/lib/support-actions.ts and app/lib/support-confirm.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'request-apply-pass');
}
