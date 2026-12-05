import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  clearOutreachTexts,
  undoOutreachTexts,
  getOutreachStatus,
  getSessionContext,
  recordOutreachText,
  sendOutreachPush,
  SESSION_COOKIE_NAME,
  TOURNAMENT_IDS,
} from '../../../lib/pool-store';

// Message Your Pool: the commissioner's app notification and text progress for one tournament.
//   GET  ?tournament=masters                         → status
//   POST { tournamentId, action: 'push', title, body } → sends the app notification
//   POST { tournamentId, action: 'text', memberIds }   → logs texts opened (null = the group text)
//   POST { tournamentId, action: 'undo', memberIds } → back to not texted (opened, never sent)
//   POST { tournamentId, action: 'clear' }             → "Start over" on one-by-one texts

async function commissioner() {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  return session.user;
}

function tournamentOf(value: unknown) {
  return typeof value === 'string' && (TOURNAMENT_IDS as readonly string[]).includes(value) ? value : null;
}

export async function GET(request: Request) {
  const user = await commissioner();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const tournamentId = tournamentOf(new URL(request.url).searchParams.get('tournament'));
  if (!tournamentId) return NextResponse.json({ error: 'Pick a tournament.' }, { status: 400 });
  try {
    return NextResponse.json(await getOutreachStatus(user.id, tournamentId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load.' }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const user = await commissioner();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json()) as { tournamentId?: unknown; action?: unknown; title?: unknown; body?: unknown; memberIds?: unknown };
    const tournamentId = tournamentOf(body.tournamentId);
    if (!tournamentId) throw new Error('Pick a tournament.');
    if (body.action === 'push') {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const text = typeof body.body === 'string' ? body.body.trim() : '';
      if (!title || !text) throw new Error('The notification is empty.');
      await sendOutreachPush(user.id, tournamentId, { title, body: text });
    } else if (body.action === 'text') {
      const ids = Array.isArray(body.memberIds) ? body.memberIds.filter((id): id is string | null => id === null || typeof id === 'string').slice(0, 200) : [];
      if (ids.length === 0) throw new Error('No one to log.');
      await recordOutreachText(user.id, tournamentId, ids);
    } else if (body.action === 'undo') {
      const ids = Array.isArray(body.memberIds) ? body.memberIds.filter((id): id is string => typeof id === 'string').slice(0, 200) : [];
      if (ids.length === 0) throw new Error('No one to undo.');
      await undoOutreachTexts(user.id, tournamentId, ids);
    } else if (body.action === 'clear') {
      await clearOutreachTexts(user.id, tournamentId);
    } else {
      throw new Error('Unknown action.');
    }
    return NextResponse.json(await getOutreachStatus(user.id, tournamentId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Something went wrong.' }, { status: 400 });
  }
}
