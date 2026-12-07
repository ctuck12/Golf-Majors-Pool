/**
 * Instant replies (second file in the "Support auto-sender" Apps Script project, named instant.gs).
 * Every minute it looks for new customer mail to any "Send mail as" address and, if there is some,
 * starts the support agent through its API trigger (at most once every 3 minutes). The trigger's
 * token lives in Project Settings → Script Properties as ROUTINE_TOKEN, never in the code.
 * Run `setupInstant` once after adding this file: it also makes sendReadyReplies run every minute.
 */
const ROUTINE_URL = 'https://api.anthropic.com/v1/claude_code/routines/trig_01FMDhSibPa3X7BVpdwKPi98/fire';
const COOLDOWN_MS = 3 * 60 * 1000; // at most one agent run every 3 minutes

function setupInstant() {
  ScriptApp.getProjectTriggers()
    .filter((t) => ['sendReadyReplies', 'checkNewSupportMail'].includes(t.getHandlerFunction()))
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReadyReplies').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('checkNewSupportMail').timeBased().everyMinutes(1).create();
  PropertiesService.getScriptProperties().setProperty('LAST_CHECK', String(Date.now()));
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
