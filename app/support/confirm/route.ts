import { submitConfirmation, viewConfirmation, type ConfirmPage } from '../../lib/support-confirm';
import { userDataBackend } from '../../lib/pool-store';

export const dynamic = 'force-dynamic';

// The page a support confirm link opens (see app/lib/support-confirm.ts). A plain HTML page served
// by a route handler, like public/support.html, so it stays out of the iPhone app's static build.
//   GET  ?token=…  shows what will happen and a Confirm button. Never changes anything: mail
//                  scanners open links by themselves.
//   POST token, step, code (a form post from that button) makes the change.

const esc = (value: string) => value.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function body(page: ConfirmPage) {
  const lines = page.lines.map((line) => `<p>${esc(line)}</p>`).join('');
  if (page.state === 'ask') {
    return `
      <h1>${esc(page.title)}</h1>
      <div class="card">
        ${lines}
        <form method="post" action="/support/confirm" onsubmit="this.querySelector('button').disabled=true">
          <input type="hidden" name="token" value="${esc(page.token)}">
          <input type="hidden" name="step" value="${esc(page.step)}">
          <button type="submit" class="${page.danger ? 'danger' : ''}">${esc(page.button)}</button>
        </form>
      </div>
      <p class="muted">Didn't ask for this? Close this page and nothing will change. The link stops working after 24 hours.</p>`;
  }
  if (page.state === 'code') {
    return `
      <h1>${esc(page.title)}</h1>
      <div class="card">
        ${lines}
        ${page.error ? `<p class="error" role="alert">${esc(page.error)}</p>` : ''}
        <form method="post" action="/support/confirm" onsubmit="this.querySelector('button').disabled=true">
          <input type="hidden" name="token" value="${esc(page.token)}">
          <input type="hidden" name="step" value="code">
          <label for="code">6-digit code</label>
          <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required autofocus>
          <button type="submit">Change my email</button>
        </form>
        <form method="post" action="/support/confirm" class="secondary">
          <input type="hidden" name="token" value="${esc(page.token)}">
          <input type="hidden" name="step" value="resend">
          <button type="submit" class="link">Send a new code</button>
        </form>
      </div>`;
  }
  const icon = page.state === 'done' ? '<div class="badge ok">&#10003;</div>' : '<div class="badge">!</div>';
  return `
      ${icon}
      <h1>${esc(page.title)}</h1>
      <div class="card">${lines}</div>
      <p class="muted"><a href="/">Open Golf Majors Pool</a> · <a href="/support.html">Support</a></p>`;
}

function render(page: ConfirmPage, status = 200) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(page.title)} · Golf Majors Pool</title>
<link rel="icon" href="/gmp-favicon.png">
<style>
  :root { --ink: #0f1720; --muted: #5a6876; --line: #d7e0e8; --bg: #f4f7fa; --navy: #173b63; --blue: #315f95; --red: #b42318; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  header { background: #0b1626; padding: 18px 16px; text-align: center; }
  header a { display: inline-block; }
  header img { display: block; width: 280px; max-width: 80vw; height: auto; border-radius: 12px; }
  main { max-width: 520px; margin: 0 auto; padding: 8px 16px 48px; }
  h1 { font-size: 1.45rem; line-height: 1.25; margin: 28px 0 14px; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 18px 20px; }
  .card p { margin: 0 0 12px; }
  form { margin: 18px 0 0; }
  button { width: 100%; border: 0; border-radius: 12px; background: var(--blue); color: #fff; font: inherit; font-weight: 700; padding: 13px 18px; cursor: pointer; }
  button.danger { background: var(--red); }
  button:disabled { opacity: 0.6; cursor: default; }
  button.link { background: none; color: var(--navy); width: auto; padding: 6px 0; text-decoration: underline; font-weight: 600; }
  form.secondary { margin-top: 8px; text-align: center; }
  label { display: block; font-size: 0.85rem; font-weight: 700; color: var(--muted); margin-bottom: 6px; }
  input[name=code] { width: 100%; font: inherit; font-size: 1.6rem; font-weight: 800; letter-spacing: 0.4em; text-align: center; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; margin-bottom: 12px; color: var(--navy); }
  .error { color: var(--red); font-weight: 600; }
  .muted { color: var(--muted); font-size: 0.9rem; margin-top: 16px; }
  a { color: var(--navy); }
  .badge { width: 44px; height: 44px; border-radius: 22px; background: #8a96a3; color: #fff; font-weight: 800; font-size: 24px; line-height: 44px; text-align: center; margin: 28px 0 -14px; }
  .badge.ok { background: #1f7a4a; }
  footer { max-width: 520px; margin: 0 auto; padding: 16px 16px 40px; color: var(--muted); font-size: 0.85rem; border-top: 1px solid var(--line); }
</style>
</head>
<body>
<header><a href="/" aria-label="Golf Majors Pool home"><img src="/email/logo-header.jpg" alt="Golf Majors Pool" width="960" height="411"></a></header>
<main>${body(page)}
</main>
<footer>© 2026 Tucker App Studio LLC · <a href="/">golfmajorspool.com</a> · <a href="/support.html">Support</a></footer>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      // The token is in the URL: don't pass it on to other sites.
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    },
  });
}

const unavailable: ConfirmPage = { state: 'failed', title: 'Something went wrong', lines: ["We couldn't open this link right now. Please try again in a few minutes."] };

export async function GET(request: Request) {
  if (userDataBackend() !== 'postgres') return render(unavailable, 503);
  const token = new URL(request.url).searchParams.get('token') ?? '';
  try {
    const page = await viewConfirmation(token);
    return render(page, page.state === 'invalid' ? 404 : 200);
  } catch (error) {
    console.error('Support confirm page failed', error);
    return render(unavailable, 500);
  }
}

export async function POST(request: Request) {
  if (userDataBackend() !== 'postgres') return render(unavailable, 503);
  const form = await request.formData().catch(() => null);
  const field = (name: string) => {
    const value = form?.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  try {
    const page = await submitConfirmation(field('token'), field('step'), field('code'));
    return render(page, page.state === 'invalid' ? 404 : 200);
  } catch (error) {
    console.error('Support confirm failed', error);
    return render(unavailable, 500);
  }
}
