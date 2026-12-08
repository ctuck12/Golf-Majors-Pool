import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, listPoolMembers, registerUser, SESSION_COOKIE_NAME, updatePoolMember } from '../../../lib/pool-store';
import { normalizeVenmoUsername } from '../../../lib/venmo';

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);

  if (!session.user) {
    return NextResponse.json({ error: 'Sign in to manage pool members.' }, { status: 401 });
  }

  // League tools: only a commissioner of the user's current league.
  if (session.pool?.role !== 'commissioner') {
    return NextResponse.json({ error: 'You do not have access to commissioner tools.' }, { status: 403 });
  }

  try {
    const members = await listPoolMembers(session.user.id);
    return NextResponse.json({ members });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to load pool members.' },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);

  if (!session.user) {
    return NextResponse.json({ error: 'Sign in to manage pool members.' }, { status: 401 });
  }

  // League tools: only a commissioner of the user's current league.
  if (session.pool?.role !== 'commissioner') {
    return NextResponse.json({ error: 'You do not have access to commissioner tools.' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      displayName?: string;
      email?: string;
      password?: string;
      phone?: string;
      venmo?: string | null;
    };

    // Check the Venmo username before creating anyone, so a typo doesn't leave a half-made member.
    const venmo = normalizeVenmoUsername(body.venmo ?? null);

    // New members join the commissioner's own league.
    const member = await registerUser({
      displayName: body.displayName ?? '',
      email: body.email ?? '',
      password: body.password ?? '',
      joinCode: session.pool.joinCode,
      phone: body.phone,
      phoneOptional: true,
    });

    if (venmo) {
      const withVenmo = await updatePoolMember(session.user.id, member.id, { venmo });
      return NextResponse.json({ member: withVenmo });
    }

    return NextResponse.json({ member });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to add pool member.' },
      { status: 400 },
    );
  }
}
