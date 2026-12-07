// Transactional email through Resend's HTTP API (no SDK needed). Configured by two env vars:
// RESEND_API_KEY and EMAIL_FROM (e.g. "Golf Majors Pool <no-reply@yourdomain.com>").

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

// Base URL for links in emails. Never taken from the request's Host header, which a caller controls.
export function appBaseUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:3000';
}

// The logo at the top of every email: the image alone, its rounded corners built in. (A dark box
// around it turned into a pale frame in Gmail's dark mode, which lightens dark backgrounds.)
function emailHeader() {
  return `<img src="${appBaseUrl()}/email/logo-header-rounded.png" width="480" height="173" alt="Golf Majors Pool" style="display:block;width:100%;max-width:480px;height:auto;margin:0 auto 28px;border:0;outline:none;text-decoration:none">`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

// Made-up accounts (the Demo League's sample members use @example.com) never get real email.
const isPlaceholderAddress = (address: string) => /@example\.(com|org|net)$/i.test(address.trim());

async function sendEmail(input: { to: string; subject: string; html: string; text: string }) {
  const to = input.to.split(',').map((a) => a.trim()).filter((a) => a && !isPlaceholderAddress(a));
  if (to.length === 0) return;
  input = { ...input, to: to.join(',') };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, ...input }),
  });

  if (!res.ok) {
    throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
  }
}

export async function sendPasswordResetEmail(input: { to: string; displayName: string; token: string; code: string }) {
  const link = `${appBaseUrl()}/?reset=${encodeURIComponent(input.token)}`;
  const name = escapeHtml(input.displayName);

  await sendEmail({
    to: input.to,
    subject: `${input.code} is your Golf Majors Pool reset code`,
    text: [
      `Hi ${input.displayName},`,
      '',
      `Your password reset code is ${input.code}. Enter it in the app, or use this link to set a new password:`,
      link,
      '',
      "The code and link work once and expire in 1 hour. If you didn't ask for this, you can ignore this email.",
    ].join('\n'),
    html: `
      <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f1720">
        ${emailHeader()}
        <h2 style="margin:0 0 16px">Reset your password</h2>
        <p>Hi ${name},</p>
        <p>Enter this code in the app:</p>
        <p style="margin:16px 0;font-size:32px;font-weight:800;letter-spacing:8px;color:#173b63">${input.code}</p>
        <p>Or tap the button below to set a new password for Golf Majors Pool.</p>
        <p style="margin:24px 0">
          <a href="${link}" style="background:#315f95;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;display:inline-block">Set a new password</a>
        </p>
        <p style="font-size:13px;color:#5b6b79">The code and link work once and expire in 1 hour. If you didn't ask for this, you can ignore this email.</p>
      </div>`,
  });
}

// The 6-digit code a new account confirms its email with.
export async function sendVerificationCodeEmail(input: { to: string; displayName: string; code: string }) {
  const name = escapeHtml(input.displayName);
  await sendEmail({
    to: input.to,
    subject: `${input.code} is your Golf Majors Pool code`,
    text: [
      `Hi ${input.displayName},`,
      '',
      `Your Golf Majors Pool confirmation code is ${input.code}.`,
      '',
      "Enter it in the app to confirm your email. It expires in 30 minutes. If you didn't sign up, you can ignore this email.",
    ].join('\n'),
    html: `
      <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f1720">
        ${emailHeader()}
        <h2 style="margin:0 0 16px">Confirm your email</h2>
        <p>Hi ${name},</p>
        <p>Enter this code in the app to confirm your email:</p>
        <p style="margin:20px 0;font-size:34px;font-weight:800;letter-spacing:8px;color:#173b63">${input.code}</p>
        <p style="font-size:13px;color:#5b6b79">It expires in 30 minutes. If you didn't sign up for Golf Majors Pool, you can ignore this email.</p>
      </div>`,
  });
}

// A plain operational alert to the app admins (live scoring down, then recovered).
export async function sendAdminAlertEmail(input: { to: string[]; subject: string; lines: string[] }) {
  await sendEmail({
    to: input.to.join(','),
    subject: input.subject,
    text: input.lines.join('\n'),
    html: `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;color:#0f1720">${input.lines
      .map((line) => `<p style="margin:0 0 10px">${escapeHtml(line)}</p>`)
      .join('')}</div>`,
  });
}

// A commissioner's nudge to their league: make your picks, or pay your entry fee.
export async function sendReminderEmail(input: {
  to: string;
  displayName: string;
  kind: 'pay' | 'picks';
  leagueName: string;
  tournamentName: string;
  entryFee: number;
  commissionerName: string;
}) {
  const first = input.displayName.split(' ')[0] || input.displayName;
  const fee = input.entryFee > 0 ? `$${Number.isInteger(input.entryFee) ? input.entryFee : input.entryFee.toFixed(2)} ` : '';
  const subject = input.kind === 'picks' ? `Your ${input.tournamentName} picks are due` : `Reminder: your ${input.tournamentName} entry fee`;
  const lines =
    input.kind === 'picks'
      ? [
          `Hi ${first},`,
          `Picks are open for ${input.tournamentName} in ${input.leagueName}, and you haven't made yours yet. Pick your 6 golfers in the app before the first tee time on Thursday.`,
        ]
      : [
          `Hi ${first},`,
          `Your ${input.tournamentName} picks are in for ${input.leagueName}, but your ${fee}entry fee hasn't been marked as paid yet. Open the app and pay from your entry, or tap "I already paid" if you have.`,
        ];
  const footer = `Sent by ${input.commissionerName}, your commissioner.`;
  const link = appBaseUrl();
  await sendEmail({
    to: input.to,
    subject,
    text: [...lines, link, footer].join('\n\n'),
    html: `
      <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f1720">
        ${emailHeader()}
        ${lines.map((line) => `<p style="margin:0 0 14px;line-height:1.5">${escapeHtml(line)}</p>`).join('')}
        <p style="margin:24px 0">
          <a href="${link}" style="background:#315f95;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;display:inline-block">${input.kind === 'picks' ? 'Make my picks' : 'Open Golf Majors Pool'}</a>
        </p>
        <p style="font-size:13px;color:#5b6b79">${escapeHtml(footer)}</p>
      </div>`,
  });
}

// A commissioner whose league hasn't been renewed for the new season: members can't make picks
// or join until they do.
export async function sendRenewalReminderEmail(input: {
  to: string;
  displayName: string;
  leagueName: string;
  season: number;
  nextEventName: string | null;
  nextLockText: string | null;
  urgent: boolean;
}) {
  const first = input.displayName.split(' ')[0] || input.displayName;
  const subject = input.urgent && input.nextEventName
    ? `${input.leagueName} can't make ${input.nextEventName} picks yet`
    : `Renew ${input.leagueName} for the ${input.season} season`;
  const lines = [
    `Hi ${first},`,
    `${input.leagueName} needs its ${input.season} season pass. Until you renew it, your members can't make picks or join the league.`,
    input.nextEventName && input.nextLockText
      ? `${input.nextEventName} picks lock ${input.nextLockText}. Renewing takes a minute in the app: open the Admin tab and tap Renew.`
      : 'Renewing takes a minute in the app: open the Admin tab and tap Renew.',
    'One season pass covers every major left this season. Nothing renews automatically.',
  ];
  const link = appBaseUrl();
  await sendEmail({
    to: input.to,
    subject,
    text: [...lines, link].join('\n\n'),
    html: `
      <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f1720">
        ${emailHeader()}
        ${lines.map((line) => `<p style="margin:0 0 14px;line-height:1.5">${escapeHtml(line)}</p>`).join('')}
        <p style="margin:24px 0">
          <a href="${link}" style="background:#315f95;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;display:inline-block">Renew ${escapeHtml(input.leagueName)}</a>
        </p>
      </div>`,
  });
}

export type SetupChecklistItem = { title: string; detail: string; done: boolean };

export type SetupReminderEmailInput = {
  to: string;
  displayName: string;
  leagueName: string;
  season: number;
  // "Set your entry fees and choose your payout plan for the 2027 season."
  summary: string;
  checklist: SetupChecklistItem[];
  memberCount: number;
  joinCode: string;
  nextEventName: string;
  nextLockText: string;
  // Picks-lock times for the season's majors still to come (Central time).
  keyDates: { name: string; lockText: string }[];
  urgent: boolean;
};

// The "set up your pool" reminder's subject, text and HTML (see app/lib/setup-reminders.ts).
export function setupReminderEmailContent(input: SetupReminderEmailInput) {
  const first = input.displayName.split(' ')[0] || input.displayName;
  const subject = input.urgent
    ? `Finish setting up ${input.leagueName} before ${input.nextEventName}`
    : `Get ${input.leagueName} ready for the ${input.season} season`;
  const intro = `${input.leagueName} is active for the ${input.season} season. Before ${input.nextEventName} picks lock ${input.nextLockText}, finish setting it up in the Commissioner Hub. It takes about 3 minutes.`;
  const joinLink = `${appBaseUrl()}/?join=${encodeURIComponent(input.joinCode)}`;
  const others = input.memberCount - 1;
  const inviteLead = others > 0
    ? `${others} ${others === 1 ? 'member has' : 'members have'} joined so far. To invite more, share your join code`
    : 'No one else has joined yet. To invite your members, share your join code';
  const footer = `You're getting this because you're the commissioner of ${input.leagueName}. We send at most three of these a season, and they stop once setup is done.`;
  const link = `${appBaseUrl()}/?tab=commissioner`;

  const text = [
    `Hi ${first},`,
    intro,
    `Still to do: ${input.summary.charAt(0).toLowerCase()}${input.summary.slice(1)}`,
    input.checklist.map((item) => `${item.done ? '[x]' : '[ ]'} ${item.title}: ${item.detail}`).join('\n'),
    `Open the Commissioner Hub: ${link}`,
    `${inviteLead} ${input.joinCode} or this link: ${joinLink}`,
    `Key dates (picks lock, Central time):\n${input.keyDates.map((d) => `${d.name}: ${d.lockText}`).join('\n')}`,
    footer,
  ].join('\n\n');

  const check = (done: boolean) => done
    ? '<div style="width:22px;height:22px;border-radius:11px;background:#1f7a4a;color:#ffffff;font-size:13px;font-weight:800;line-height:22px;text-align:center">&#10003;</div>'
    : '<div style="width:18px;height:18px;border-radius:11px;border:2px solid #c9d4de;background:#ffffff"></div>';
  const rows = input.checklist.map((item, i) => {
    const line = i ? 'border-top:1px solid #eef2f5;' : '';
    return `
          <tr>
            <td style="width:22px;padding:13px 0 13px 14px;vertical-align:top;${line}">${check(item.done)}</td>
            <td style="padding:13px 14px 13px 12px;vertical-align:top;${line}">
              <div style="font-size:15px;font-weight:800;line-height:1.3;color:${item.done ? '#3d4b58' : '#0f1720'}">${escapeHtml(item.title)}</div>
              <div style="font-size:13px;line-height:1.4;color:#5b6b79;margin-top:2px">${escapeHtml(item.detail)}</div>
            </td>
          </tr>`;
  }).join('');
  const dates = input.keyDates.map((d) => `
          <tr>
            <td style="padding:4px 12px 4px 0;font-size:13.5px;font-weight:700;color:#0f1720;white-space:nowrap;vertical-align:top">${escapeHtml(d.name)}</td>
            <td style="padding:4px 0;font-size:13.5px;color:#3d4b58;vertical-align:top">${escapeHtml(d.lockText)}</td>
          </tr>`).join('');
  const doneCount = input.checklist.filter((item) => item.done).length;

  const html = `
      <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f1720">
        <div style="display:none;max-height:0;overflow:hidden">${escapeHtml(input.summary)}</div>
        ${emailHeader()}
        <h2 style="margin:0 0 16px">Get ready for ${input.season}</h2>
        <p style="margin:0 0 14px;line-height:1.5">Hi ${escapeHtml(first)},</p>
        <p style="margin:0 0 14px;line-height:1.5">${escapeHtml(intro)}</p>
        <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#5b6b79">${doneCount} of ${input.checklist.length} done</p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:separate;border:1px solid #e3e9ef;border-radius:14px">${rows}
        </table>
        <p style="margin:24px 0">
          <a href="${link}" style="background:#315f95;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;display:inline-block">Open the Commissioner Hub</a>
        </p>
        <p style="margin:0 0 14px;line-height:1.5">${escapeHtml(inviteLead)} <b>${escapeHtml(input.joinCode)}</b> or <a href="${joinLink}" style="color:#315f95;font-weight:700">your invite link</a>.</p>
        ${input.keyDates.length ? `<p style="margin:20px 0 6px;font-size:12px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;color:#5b6b79">Key dates · picks lock (Central time)</p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 18px">${dates}
        </table>` : ''}
        <p style="font-size:13px;color:#5b6b79">${escapeHtml(footer)}</p>
      </div>`;
  return { subject, text, html };
}

export async function sendSetupReminderEmail(input: SetupReminderEmailInput) {
  await sendEmail({ to: input.to, ...setupReminderEmailContent(input) });
}

// ── Support confirm links (app/lib/support-confirm.ts) ──────────────────────
// Emails about a change support was asked to make: a link the account's owner must open and confirm
// (nothing changes until they do), the code that proves a new address gets mail, and notices after.

export type NoticeEmailInput = {
  to: string;
  subject: string;
  // Hidden preview line shown by mail apps next to the subject.
  preview: string;
  heading: string;
  displayName: string;
  lines: string[];
  // A big code (the 6-digit code for an email change).
  code?: string;
  button?: { label: string; link: string };
  footer: string;
};

export function noticeEmailContent(input: NoticeEmailInput) {
  const first = input.displayName.split(' ')[0] || input.displayName;
  const text = [
    `Hi ${first},`,
    ...input.lines,
    ...(input.code ? [`Your code: ${input.code}`] : []),
    ...(input.button ? [`${input.button.label}: ${input.button.link}`] : []),
    input.footer,
  ].join('\n\n');
  const html = `
      <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f1720">
        <div style="display:none;max-height:0;overflow:hidden">${escapeHtml(input.preview)}</div>
        ${emailHeader()}
        <h2 style="margin:0 0 16px">${escapeHtml(input.heading)}</h2>
        <p style="margin:0 0 14px;line-height:1.5">Hi ${escapeHtml(first)},</p>
        ${input.lines.map((line) => `<p style="margin:0 0 14px;line-height:1.5">${escapeHtml(line)}</p>`).join('')}
        ${input.code ? `<p style="margin:20px 0;font-size:34px;font-weight:800;letter-spacing:8px;color:#173b63">${input.code}</p>` : ''}
        ${input.button ? `<p style="margin:24px 0">
          <a href="${input.button.link}" style="background:#315f95;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;display:inline-block">${escapeHtml(input.button.label)}</a>
        </p>` : ''}
        <p style="font-size:13px;color:#5b6b79">${escapeHtml(input.footer)}</p>
      </div>`;
  return { subject: input.subject, text, html };
}

export async function sendNoticeEmail(input: NoticeEmailInput) {
  await sendEmail({ to: input.to, ...noticeEmailContent(input) });
}
