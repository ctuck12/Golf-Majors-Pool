import { cookies } from 'next/headers';
import { getSessionContext, SESSION_COOKIE_NAME, userDataBackend } from '../../../lib/pool-store';
import { recordSupportContact, supportRefFor } from '../../../lib/support-ref';

// The signed-in user's support reference code (GET), and a record of what they were on when
// they tapped "Contact us" (POST { app, device, screen, build }). See app/lib/support-ref.ts.
async function signedIn() {
  if (userDataBackend() !== 'postgres') return null;
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  return session.user ? session : null;
}

export async function GET() {
  const session = await signedIn();
  if (!session?.user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    return Response.json({ code: await supportRefFor(session.user.id) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Unable to make a reference.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await signedIn();
  if (!session?.user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const code = await recordSupportContact(session.user.id, session.pool?.id ?? null, {
      app: typeof body.app === 'string' ? body.app : undefined,
      device: typeof body.device === 'string' ? body.device : undefined,
      screen: typeof body.screen === 'string' ? body.screen : undefined,
      build: typeof body.build === 'string' ? body.build : undefined,
    });
    return Response.json({ code });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Unable to save.' }, { status: 500 });
  }
}
