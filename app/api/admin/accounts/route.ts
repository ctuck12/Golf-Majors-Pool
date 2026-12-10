import { cookies } from 'next/headers';
import { requireAdminRequest } from '../../../lib/admin-auth';
import { adminDeleteAccount, adminFindAccount, getSessionContext, SESSION_COOKIE_NAME } from '../../../lib/pool-store';

// App admin only. GET ?email= → that account and its leagues (or { account: null }).
// DELETE { userId } → deletes that account (All Leagues → Delete an account).
export async function GET(request: Request) {
  const denied = await requireAdminRequest(request);
  if (denied) return denied;
  const email = new URL(request.url).searchParams.get('email') ?? '';
  if (!email.trim()) return Response.json({ error: 'Enter an email.' }, { status: 400 });
  return Response.json({ account: await adminFindAccount(email) });
}

export async function DELETE(request: Request) {
  const denied = await requireAdminRequest(request);
  if (denied) return denied;
  try {
    const session = await getSessionContext((await cookies()).get(SESSION_COOKIE_NAME)?.value);
    if (!session.user) return Response.json({ error: 'Sign in as the app admin.' }, { status: 401 });
    const body = (await request.json()) as { userId?: string };
    await adminDeleteAccount(session.user.id, body.userId ?? '');
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Unable to delete the account.' }, { status: 400 });
  }
}
