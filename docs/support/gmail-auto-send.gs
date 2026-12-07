/**
 * Support auto-sender (Google Apps Script)
 * ----------------------------------------
 * The support agent (Claude) writes each reply as a Gmail draft and labels the thread
 * "Support/Ready to send". This script runs every 5 minutes and sends those drafts FROM THE ADDRESS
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
 * the banner at the top of every reply from that domain, sized to BANNER_WIDTH with BANNER_GAP of space
 * below it. New app = new template email, nothing else.
 *
 * Help screenshots: a reply may hold [[shot:name]] lines; each becomes the marked-up picture at
 * https://<the app's domain>/help/name.png (see withShots_). After pasting an update that adds this,
 * run `setup` once more and approve the new "connect to an external service" permission (it checks
 * each picture exists before sending).
 *
 * Instant replies live in a second file, instant.gs (docs/support/gmail-instant.gs); its
 * setupInstant makes this script send every minute and start the agent as soon as mail arrives.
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
const BANNER_WIDTH = 240; // logo width at the top of every reply (px)
const BANNER_GAP = 20; // space between the logo and "Hi …" (px)
const SHOT_WIDTH = 300; // help screenshots in replies (px)
const MAX_SHOTS = 3; // most help screenshots one reply may carry

function setup() {
  Object.values(LABELS).forEach(labelNamed_);
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'sendReadyReplies')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReadyReplies').timeBased().everyMinutes(5).create();
  sendReadyReplies();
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

      const body = withShots_(replyHtml_(draft.getMessage().getBody()), alias.sendAsEmail);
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
      const src = /\ssrc="([^"]*)"/i.exec(img[0]);
      const alt = /\salt="([^"]*)"/i.exec(img[0]);
      // Every app's logo the same size, with the same breathing room before "Hi …".
      if (src) {
        banner = '<div style="margin:0 0 ' + BANNER_GAP + 'px"><img src="' + src[1] + '" alt="' + (alt ? alt[1] : '') +
          '" width="' + BANNER_WIDTH + '" style="display:block;border:0;width:' + BANNER_WIDTH + 'px;max-width:100%;height:auto"></div>';
      }
    }
    break;
  }
  return (cache[domain] = banner);
}

// Help screenshots: the agent writes [[shot:make-picks]] on a line of its own, and it becomes that
// app's marked-up picture, https://<the address's domain>/help/make-picks.png (Gmail drops images from
// drafts the agent makes, so they're added here). A name that isn't on the site, a broken tag, or more
// than MAX_SHOTS stops the send ("Send failed"), so a customer never gets a broken picture.
function withShots_(html, address) {
  const base = 'https://' + address.split('@')[1].toLowerCase() + '/help/';
  let count = 0;
  const out = html.replace(/<p[^>]*>\s*\[\[shot:([a-z0-9-]+)\]\]\s*<\/p>|\[\[shot:([a-z0-9-]+)\]\]/gi, (match, a, b) => {
    const name = (a || b).toLowerCase();
    const url = base + name + '.png';
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
    const type = String(res.getHeaders()['Content-Type'] || res.getHeaders()['content-type'] || '');
    if (res.getResponseCode() !== 200 || type.indexOf('image/') !== 0) throw new Error('No help screenshot named "' + name + '"');
    count += 1;
    return '<div style="margin:2px 0 18px"><img src="' + url + '" alt="Screenshot: ' + name.replace(/-/g, ' ') + '" width="' + SHOT_WIDTH +
      '" style="display:block;border:0;width:' + SHOT_WIDTH + 'px;max-width:100%;height:auto;border-radius:12px"></div>';
  });
  if (count > MAX_SHOTS) throw new Error('More than ' + MAX_SHOTS + ' help screenshots');
  if (/\[\[\s*shot/i.test(out)) throw new Error('A help screenshot tag is written wrong');
  return out;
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
