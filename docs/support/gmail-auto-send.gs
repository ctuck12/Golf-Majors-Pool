/**
 * Support auto-sender (Google Apps Script)
 * ----------------------------------------
 * The support agent (Claude) writes each reply as a Gmail draft and labels the thread
 * "Support/Ready to send". This script runs every minute and sends those drafts FROM THE ADDRESS
 * THE CUSTOMER WROTE TO (support@golfmajorspool.com, help@…, a future app's address, …) with that
 * address's own Gmail signature, then deletes the draft and relabels the thread "Support/Sent".
 *
 * It works for every app automatically: any "Send mail as" address in Gmail settings is picked up,
 * along with its display name and signature. Nothing to edit when you add an app — just add its
 * address under Gmail Settings → Accounts → "Send mail as" and give it a signature.
 *
 * Setup (once, ~5 minutes):
 *  1. Go to https://script.google.com → New project. Name it "Support auto-sender".
 *  2. Replace everything in Code.gs with this file. Save.
 *  3. Left sidebar → Services (+) → "Gmail API" → Add.
 *  4. Run the function `setup` once (select it at the top, press Run) and approve the permissions.
 *     It creates the labels and a 5-minute trigger.
 *
 * Banner: if a thread labeled "Templates" holds a message sent from the alias's domain (e.g. your
 * "Golf Majors Pool Support Response Template"), the image at the top of that template is added as
 * the banner at the top of every reply from that domain. New app = new template email, nothing else.
 *
 * Instant replies: every minute `checkNewSupportMail` looks for new mail to your "Send mail as"
 * addresses and, when there is some, starts the support agent through its API trigger. Store the
 * trigger's token under Project Settings → Script Properties as ROUTINE_TOKEN (never in this code).
 *
 * Safety: it only sends a draft when (a) the thread has the "Ready to send" label, (b) the thread's
 * latest real message is still the customer's (nobody replied in the meantime), and (c) the customer
 * wrote to one of your "Send mail as" addresses. Anything else gets "Support/Send failed" and is left
 * for you, draft intact.
 */

const LABELS = {
  ready: 'Support/Ready to send',
  sent: 'Support/Sent',
  failed: 'Support/Send failed',
};
const TEMPLATE_LABEL = 'Templates';
const P_STYLE = 'margin:0 0 18px;font-size:15px;line-height:22px';
const ROUTINE_URL = 'https://api.anthropic.com/v1/claude_code/routines/trig_01FMDhSibPa3X7BVpdwKPi98/fire';
const COOLDOWN_MS = 3 * 60 * 1000; // at most one agent run every 3 minutes

function setup() {
  Object.values(LABELS).forEach(labelNamed_);
  ScriptApp.getProjectTriggers()
    .filter((t) => ['sendReadyReplies', 'checkNewSupportMail'].includes(t.getHandlerFunction()))
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReadyReplies').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('checkNewSupportMail').timeBased().everyMinutes(1).create();
  PropertiesService.getScriptProperties().setProperty('LAST_CHECK', String(Date.now()));
  sendReadyReplies();
}

// Start the support agent as soon as a customer email arrives at any "Send mail as" address.
function checkNewSupportMail() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('ROUTINE_TOKEN');
  if (!token) return;
  const now = Date.now();
  if (now - Number(props.getProperty('LAST_FIRE') || 0) < COOLDOWN_MS) return;
  const since = Number(props.getProperty('LAST_CHECK') || now);

  const aliases = (Gmail.Users.Settings.SendAs.list('me').sendAs || []).filter((s) => !s.isPrimary);
  if (!aliases.length) return;
  const domains = [...new Set(aliases.map((a) => a.sendAsEmail.split('@')[1].toLowerCase()))];
  const query = '{' + aliases.map((a) => 'to:' + a.sendAsEmail).join(' ') + '}' +
    ' after:' + Math.floor((since - 60 * 1000) / 1000) +
    ' -from:me ' + domains.map((d) => '-from:' + d).join(' ') +
    ' -from:noreply -from:no-reply -from:mailer-daemon -in:spam';

  const fresh = GmailApp.search(query, 0, 20).some((t) => t.getLastMessageDate().getTime() > since);
  if (!fresh) {
    props.setProperty('LAST_CHECK', String(now));
    return;
  }

  const res = UrlFetchApp.fetch(ROUTINE_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + token,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'experimental-cc-routine-2026-04-01',
    },
    payload: JSON.stringify({ text: 'A new support email just arrived. Check the support inbox now.' }),
    muteHttpExceptions: true,
  });
  props.setProperty('LAST_FIRE', String(now));
  if (res.getResponseCode() < 300) {
    props.setProperty('LAST_CHECK', String(now));
  } else {
    console.error('Agent API call failed: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300));
  }
}

function sendReadyReplies() {
  const ready = GmailApp.getUserLabelByName(LABELS.ready);
  if (!ready) return;
  const threads = ready.getThreads(0, 50);
  if (!threads.length) return;

  const sendAs = Gmail.Users.Settings.SendAs.list('me').sendAs || [];
  const ours = new Set(sendAs.map((s) => s.sendAsEmail.toLowerCase()));
  const aliases = sendAs.filter((s) => !s.isPrimary);
  const drafts = GmailApp.getDrafts();
  const banners = {};

  threads.forEach((thread) => {
    try {
      const draft = drafts.find((d) => d.getMessage().getThread().getId() === thread.getId());
      if (!draft) throw new Error('No draft in this thread');

      const real = thread.getMessages().filter((m) => !m.isDraft());
      const last = real[real.length - 1];
      if (!last || ours.has(addressOf_(last.getFrom()))) {
        throw new Error('Someone already replied after the draft was written');
      }

      const alias = aliasFor_(real, aliases);
      if (!alias) throw new Error('Customer did not write to a "Send mail as" address');

      const body = replyHtml_(draft.getMessage().getBody());
      if (!body.replace(/<[^>]*>/g, '').trim()) throw new Error('Draft is empty');
      const signature = alias.signature ? '<br><div class="gmail_signature">' + alias.signature + '</div>' : '';

      const html = bannerFor_(alias.sendAsEmail, banners) + styled_(body) + signature;
      last.reply('', {
        htmlBody: html,
        from: alias.sendAsEmail,
        name: alias.displayName || undefined,
      });
      draft.deleteDraft();
      thread.removeLabel(ready);
      thread.addLabel(labelNamed_(LABELS.sent));
    } catch (err) {
      console.error(thread.getFirstMessageSubject() + ': ' + err);
      thread.removeLabel(ready);
      thread.addLabel(labelNamed_(LABELS.failed));
    }
  });
}

// The address (among your "Send mail as" aliases) the customer wrote to, newest message first.
function aliasFor_(messages, aliases) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const to = [m.getTo(), m.getCc(), m.getHeader('Delivered-To'), m.getHeader('X-Original-To')].join(',').toLowerCase();
    const hit = aliases.find((a) => to.includes(a.sendAsEmail.toLowerCase()));
    if (hit) return hit;
  }
  return null;
}

// The draft's own text, without the quoted original Gmail appends below it.
function replyHtml_(html) {
  let body = html;
  for (const marker of ['<div class="gmail_extra"', '<div class="gmail_quote"', '<blockquote class="gmail_quote"']) {
    const at = body.indexOf(marker);
    if (at >= 0) body = body.slice(0, at);
  }
  return body.replace(/<\/?(html|body)[^>]*>/gi, '').replace(/(<br\s*\/?>\s*)+$/i, '').trim();
}

// The banner image at the top of the "Templates" email sent from this address's domain, if any.
function bannerFor_(address, cache) {
  const domain = address.split('@')[1].toLowerCase();
  if (domain in cache) return cache[domain];
  let banner = '';
  const label = GmailApp.getUserLabelByName(TEMPLATE_LABEL);
  const threads = label ? label.getThreads(0, 50) : [];
  for (const thread of threads) {
    const m = thread.getMessages()[0];
    if (!addressOf_(m.getFrom()).endsWith('@' + domain)) continue;
    const html = m.getBody();
    const img = /<img[^>]*>/i.exec(html);
    const firstText = html.search(/<(p|table)[\s>]/i);
    if (img && (firstText < 0 || img.index < firstText)) {
      banner = img[0].replace(/\s(class|tabindex)="[^"]*"/gi, '').replace(/cursor:\s*pointer;?\s*/i, '');
    }
    break;
  }
  return (cache[domain] = banner);
}

// Match the templates' paragraph spacing.
function styled_(html) {
  return '<div style="font-size:15px;line-height:22px">' + html.replace(/<p>/gi, '<p style="' + P_STYLE + '">') + '</div>';
}

function addressOf_(from) {
  const m = /<([^>]+)>/.exec(from);
  return (m ? m[1] : from).trim().toLowerCase();
}

function labelNamed_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}
