// Builds the marked-up help screenshots the support agent puts in replies (public/help/*.png).
// Each shot is a phone-sized screen with the thing to tap circled in red and numbered to match the
// steps in the reply. The list of shots and when to use each is in docs/support/SUPPORT_GUIDE.md
// ("Help screenshots"); keep the two in step.
//
// Run it against a local copy of the app that has a filled Demo League (Admin → Fill demo league),
// signed in as that league's commissioner and as one of its members:
//
//   BASE_URL=http://localhost:3600 \
//   COMMISH_EMAIL=... COMMISH_PASSWORD=... MEMBER_EMAIL=... MEMBER_PASSWORD=... \
//   node scripts/help-shots.mjs [shot-name ...]
//
// Re-run it whenever a screen it shows changes. Never point it at production accounts.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import sharp from 'sharp';

// Playwright isn't a dependency of the app; use the copy installed on the machine (found via NODE_PATH).
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE = process.env.BASE_URL || 'http://localhost:3600';
const OUT = path.join(__dirname, '..', 'public', 'help');
const RED = '#e5372b';

async function signedIn(browser, email, password) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const res = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email, password } });
  if (!res.ok()) throw new Error(`Sign-in failed for ${email}: ${res.status()}`);
  const p = await ctx.newPage();
  // Hide Next's dev overlay, the first-run tips and the "turn on notifications" nudges.
  await p.addInitScript(() => {
    try { localStorage.setItem('gmp-tips-off', '1'); } catch {}
    document.addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = 'nextjs-portal{display:none!important}';
      document.head.appendChild(s);
    });
  });
  return { ctx, p };
}

async function home(p) {
  await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3500);
  await dismiss(p);
}

async function dismiss(p) {
  for (const t of ['Turn off tips', 'No thanks', 'Skip for now', 'Not now']) {
    const x = p.getByText(t, { exact: true });
    if (await x.count()) { await x.first().click().catch(() => {}); await p.waitForTimeout(400); }
  }
}

const tab = (p, name) => p.locator('button', { hasText: new RegExp(`^${name}$`) }).first();

async function tap(locator, wait = 1200) {
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
  await locator.page().waitForTimeout(wait);
}

// Circle each target (numbered when there's more than one), save the band of the screen that holds
// them, and put the step text in a strip under the picture, so nothing in the app is covered.
// marks: [{ el: Locator, label?: string, pad?: number }]
async function shot(p, name, marks) {
  await clearMarks(p);
  await marks[0].el.scrollIntoViewIfNeeded();
  const boxes = [];
  for (const m of marks) {
    const box = await m.el.boundingBox();
    if (!box) throw new Error(`${name}: a target isn't on screen`);
    boxes.push(box);
  }
  const numbered = marks.length > 1;
  await p.evaluate(({ boxes, pads, numbered, RED }) => {
    const layer = document.createElement('div');
    layer.id = 'help-marks';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    boxes.forEach((b, i) => {
      const pad = pads[i] ?? 6;
      const ring = document.createElement('div');
      ring.style.cssText = `position:absolute;left:${Math.max(2, b.x - pad)}px;top:${b.y - pad}px;width:${Math.min(b.width + pad * 2, window.innerWidth - 4)}px;height:${b.height + pad * 2}px;border:3px solid ${RED};border-radius:14px;box-shadow:0 0 0 4px rgba(229,55,43,0.18)`;
      layer.appendChild(ring);
      if (numbered) {
        const n = document.createElement('div');
        n.textContent = String(i + 1);
        n.style.cssText = `position:absolute;left:${Math.max(2, b.x - pad - 12)}px;top:${Math.max(2, b.y - pad - 12)}px;width:26px;height:26px;border-radius:50%;background:${RED};color:#fff;font:800 15px/26px -apple-system,system-ui,sans-serif;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.25)`;
        layer.appendChild(n);
      }
    });
    document.body.appendChild(layer);
  }, { boxes, pads: marks.map((m) => m.pad), numbered, RED });
  const vp = p.viewportSize();
  const top = Math.min(...boxes.map((b) => b.y)) - 90;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 90;
  let y = Math.max(0, top);
  let h = Math.max(bottom - y, 460);
  if (y + h > vp.height) { y = Math.max(0, vp.height - h); h = vp.height - y; }
  const png = await p.screenshot({ clip: { x: 0, y, width: vp.width, height: h } });
  await clearMarks(p);
  await compose(p.context(), name, png, marks.map((m) => m.label).filter(Boolean), numbered);
}

// The screen, with rounded corners, above a strip of numbered steps. Saved as a small palette PNG.
async function compose(ctx, name, png, steps, numbered) {
  const page = await ctx.newPage();
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const rows = steps.map((t, i) => `<div class="row">${numbered ? `<span class="n">${i + 1}</span>` : ''}<span>${esc(t)}</span></div>`).join('');
  await page.setContent(`<html><body style="margin:0;background:#fff">
    <div id="card" style="width:390px;padding:12px;box-sizing:border-box;background:#eef3f8;font-family:-apple-system,system-ui,sans-serif">
      <img src="data:image/png;base64,${png.toString('base64')}" style="width:100%;display:block;border-radius:16px;border:1px solid #d5dee8">
      ${rows ? `<div style="padding:10px 4px 2px;display:grid;gap:7px">${rows}</div>` : ''}
    </div>
    <style>.row{display:flex;gap:9px;align-items:flex-start;font-size:16px;font-weight:700;color:#14273a;line-height:1.3}
    .n{flex:0 0 22px;height:22px;border-radius:50%;background:${RED};color:#fff;font-size:13px;font-weight:800;text-align:center;line-height:22px}</style>
  </body></html>`);
  const raw = await page.locator('#card').screenshot();
  await page.close();
  await sharp(raw).png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(path.join(OUT, `${name}.png`));
  console.log('saved', name);
}

const clearMarks = (p) => p.evaluate(() => document.getElementById('help-marks')?.remove());

// ---- the shots -------------------------------------------------------------------------------

const MEMBER_SHOTS = {
  // My Entry tab → Make Picks / Edit Picks.
  'make-picks': async (p) => {
    await home(p);
    const myEntry = tab(p, 'My Entry');
    await tap(myEntry);
    const btn = p.locator('button', { hasText: /^(Make Picks|Edit Picks)$/ }).first();
    await btn.scrollIntoViewIfNeeded();
    await p.evaluate(() => window.scrollTo(0, 0));
    await shot(p, 'make-picks', [{ el: myEntry, label: 'Tap My Entry' }, { el: btn, label: 'Then Make Picks (or Edit Picks)' }]);
  },
  // Tournament tabs on Standings.
  'standings-tabs': async (p) => {
    await home(p);
    const tabs = p.getByRole('button', { name: /masters/i }).first();
    const row = tabs.locator('xpath=..');
    await shot(p, 'standings-tabs', [{ el: row, label: 'Tap a tournament to see its standings', pad: 4 }]);
  },
  // Reports menu → Season Standings etc.
  'reports-menu': async (p) => {
    await home(p);
    const reports = tab(p, 'Reports');
    await tap(reports, 900);
    const menu = p.getByText('Season Standings', { exact: true }).first();
    await shot(p, 'reports-menu', [{ el: reports, label: 'Tap Reports' }, { el: menu.locator('xpath=ancestor::*[self::button or self::a][1]'), label: 'Pick a report, like Season Standings' }]);
  },
  // The person icon (top right) that opens a member's menu. (Commissioners use the Commish tab.)
  'account-button': async (p) => {
    await home(p);
    const btn = p.locator('button').filter({ has: p.locator('svg.lucide-circle-user-round') }).first();
    await shot(p, 'account-button', [{ el: btn, label: 'Tap the person icon at the top right', pad: 5 }]);
  },
  // The menu it opens.
  'account-menu': async (p) => {
    await home(p);
    const btn = p.locator('header button, button').filter({ has: p.locator('svg.lucide-circle-user-round') }).first();
    await tap(btn, 900);
    const leagues = p.getByText('Leagues', { exact: true }).first();
    const settings = p.getByText('Settings', { exact: true }).first();
    await shot(p, 'account-menu', [{ el: leagues.locator('xpath=ancestor::*[self::button or self::a][1]'), label: 'Leagues: switch, join or invite' }, { el: settings.locator('xpath=ancestor::*[self::button or self::a][1]'), label: 'Settings: name, password, delete account' }]);
  },
  // Account menu → Leagues → Join a league.
  'join-league': async (p) => {
    await home(p);
    const btn = p.locator('button').filter({ has: p.locator('svg.lucide-circle-user-round') }).first();
    await tap(btn, 900);
    await tap(p.getByText('Leagues', { exact: true }).first(), 1200);
    const join = p.getByText('Join a league', { exact: true }).first();
    const row = join.locator('xpath=ancestor::button[1]');
    await shot(p, 'join-league', [{ el: row, label: 'Tap Join a league, then enter the code' }]);
  },
  // Account menu → Leagues: the list of their leagues to switch between.
  'switch-league': async (p) => {
    await home(p);
    const btn = p.locator('button').filter({ has: p.locator('svg.lucide-circle-user-round') }).first();
    await tap(btn, 900);
    await tap(p.getByText('Leagues', { exact: true }).first(), 1200);
    const list = p.getByText(/^Your leagues$/i).first();
    await shot(p, 'switch-league', [{ el: list.locator('xpath=..'), label: 'Tap a league to switch to it' }]);
  },
  // Account menu → Venmo.
  'member-venmo': async (p) => {
    await home(p);
    const btn = p.locator('button').filter({ has: p.locator('svg.lucide-circle-user-round') }).first();
    await tap(btn, 900);
    const venmo = p.getByText('Venmo', { exact: true }).first();
    await shot(p, 'member-venmo', [{ el: venmo.locator('xpath=ancestor::*[self::button or self::a][1]'), label: 'In the person-icon menu, tap Venmo to add or change your username' }]);
  },
};

const COMMISH_SHOTS = {
  // Commish tab, with its main tools.
  'commish-tab': async (p) => {
    await home(p);
    const c = tab(p, 'Commish');
    await shot(p, 'commish-tab', [{ el: c, label: 'Tap Commish for all your league tools' }]);
  },
  'commish-invite': (p) => commishRow(p, 'commish-invite', 'Invite & Leagues', 'Your league code and invite link'),
  'commish-entry-fees': (p) => commishRow(p, 'commish-entry-fees', /^Entry Fees/, 'Tap Entry Fees to set each fee and Venmo'),
  'commish-fee-tracker': (p) => commishRow(p, 'commish-fee-tracker', 'Entry Fee Tracker', 'Mark who has paid'),
  'commish-payouts': (p) => commishRow(p, 'commish-payouts', 'Payouts', 'Choose how the pot is split'),
  'commish-pay-winners': (p) => commishRow(p, 'commish-pay-winners', 'Pay Winners', 'Pay winners once results are final'),
  'commish-members': (p) => commishRow(p, 'commish-members', 'Member Management', 'Remove a member, make someone commissioner'),
  'commish-message': (p) => commishRow(p, 'commish-message', 'Message Your Pool', 'Text or email your league'),
  'commish-tournaments': (p) => commishRow(p, 'commish-tournaments', 'Tournaments This Season', 'Skip a tournament or play it after all'),
  'commish-season-pool': (p) => commishRow(p, 'commish-season-pool', 'Season Pool', 'A separate season-long prize'),
};

async function commishRow(p, name, title, label) {
  await home(p);
  await tap(tab(p, 'Commish'), 1500);
  await dismiss(p);
  const t = (title instanceof RegExp ? p.getByText(title) : p.getByText(title, { exact: true })).last();
  const row = t.locator('xpath=ancestor::button[1]');
  await row.scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -120));
  await p.waitForTimeout(300);
  await shot(p, name, [{ el: row, label }]);
}

(async () => {
  const only = new Set(process.argv.slice(2));
  const want = (n) => !only.size || only.has(n);
  const browser = await chromium.launch();
  try {
    const sets = [
      [process.env.MEMBER_EMAIL, process.env.MEMBER_PASSWORD, MEMBER_SHOTS],
      [process.env.COMMISH_EMAIL, process.env.COMMISH_PASSWORD, COMMISH_SHOTS],
    ];
    for (const [email, password, shots] of sets) {
      const names = Object.keys(shots).filter(want);
      if (!names.length) continue;
      if (!email || !password) throw new Error('Set MEMBER_EMAIL/MEMBER_PASSWORD and COMMISH_EMAIL/COMMISH_PASSWORD');
      const { ctx, p } = await signedIn(browser, email, password);
      for (const n of names) {
        try { await shots[n](p); } catch (err) { console.error(`FAILED ${n}: ${err.message}`); process.exitCode = 1; }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})();
