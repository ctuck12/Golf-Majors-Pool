import { handleSupportAction } from '../../../../../lib/support-actions';

export const dynamic = 'force-dynamic';

// POST { ref | email, thread? }: re-syncs the account's season pass purchases from RevenueCat (the
// same idempotent step the purchase screen runs) and lists unused and used passes. Never applies a
// pass. Support agent key or app admin only; see app/lib/support-actions.ts.
export async function POST(request: Request) {
  return handleSupportAction(request, 'check-purchases');
}
