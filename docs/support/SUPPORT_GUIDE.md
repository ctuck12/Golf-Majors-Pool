# Golf Majors Pool — Support Guide

This is the playbook the support agent reads before drafting any reply. It describes what the app
actually does today. **When the app changes, update this file in the same change.**

Support inbox: hello@, help@ and support@golfmajorspool.com all arrive in Clayton's Gmail. Replies go out
from the address the customer wrote to, with that address's Golf Majors Pool signature (added
automatically — never write a signature or sign-off name in the reply).

---

## 1. How the agent works

The step-by-step run instructions are in `docs/support/AGENT.md`. In short: the agent answers
on its own when this guide covers the question. It hands everything in §4 to Clayton.

## 2. Categories

| Category | Examples |
|---|---|
| Account | can't sign in, reset password, verification code, change email/phone, delete account |
| Joining | join code doesn't work, league full, pass expired, can't find league |
| Picks | how picks work, deadline, edit picks, missed deadline, withdrawn golfer |
| Scoring | points look wrong, tiebreaks, leaderboard not updating |
| Payments | entry fees, Venmo, "I don't use Venmo", who holds the money |
| Season pass | buying, price, upgrade, promo code, refund, "unused pass" |
| App | download, Android, notifications, app not updating, crash |
| Commissioner | running a league, transferring commissioner, invites, payouts |
| Feedback | feature requests, praise, complaints |
| Spam | sales pitches, SEO offers, unrelated — label only, no draft |

## 3. Tone

- Friendly, short, plain English. Golf buddies, not a bank. 3–6 sentences is usually right.
- Answer the actual question first, then any steps as a short numbered list.
- Use the app's real button names in quotes ("Join a league", "Forgot password").
- Thank people for bug reports and feature ideas; never promise a date for a fix or feature.
- Write as "we" — the Golf Majors Pool team. End with a short closing line ("Hope that helps!") and
  no name; the signature is added automatically.
- Start with "Hi <first name>," when the customer's name is clear, otherwise "Hi there,".

## 4. Always escalate to Clayton (never auto-send)

- Refund requests or billing disputes (Apple handles refunds, but Clayton decides the reply).
- Money disputes between members or with a commissioner (the app never holds money — see §9).
- Account deletion requests by email (Clayton does it from the admin tools, or points them to the in-app button).
- Requests to change the email on an account (only the admin can).
- Anything legal, privacy/data requests, press, partnerships, or threats.
- Scoring that looks genuinely wrong for a live tournament (possible data issue).
- Anyone angry, or a third email in the same thread without resolution.
- Anything this guide doesn't cover.

## 5. Account

**Signing up:** first and last name, email, a password of 8+ characters, and a mobile number. A league
join code is optional. We email a 6-digit verification code; a new code can be requested once a minute.
Email must be verified before saving picks or creating a league.

**Can't sign in:**
- Check the email address for typos. Passwords are at least 8 characters.
- After 10 failed attempts in 15 minutes, sign-in is paused: wait 15 minutes, or use "Forgot password".
- Sessions last 30 days and renew while you use the app.

**Forgot password:** tap "Forgot password". We email a 6-digit code and a link, both good for 1 hour.
Enter the code, choose a new password, and you're signed in. Check spam/promotions if it doesn't
arrive. (We send the same message whether or not the account exists, so if nothing arrives, they may
have signed up with a different email.)

**Support page:** golfmajorspool.com/support.html (common questions + the support email).

**Emails from the app:** the "Contact us" button (account menu, Commissioner Hub) opens an email with
the subject "Golf Majors Pool Help" ending in one line, `Support Reference: GMP-XXXXXX`. That code is the
person's account; AGENT.md explains how to look it up.

**Didn't get the verification code:** check spam/promotions, then request a new one (once a minute).

**Changing details:** name and password can be changed in the app. Phone number can be updated in the
app. Venmo username is in the account menu. **Email can't be changed by the user** → escalate.

**Delete account:** in the app open the Leagues panel → "Delete my account" → type DELETE. This
removes the account and its picks in every league. If they're the only commissioner of a league that
has other members, they must first make someone else commissioner (Member Management → the member →
"Make Commissioner"). If they ask us to do it instead, escalate.

## 6. Joining a league

- Join by entering the code under "Join a league", or by opening the invite link the commissioner sent
  (`golfmajorspool.com/?join=CODE`). New users can enter the code while creating their account.
- **"That pool join code was not recognized."** — the code is wrong or the commissioner generated a new
  one (old codes stop working). Ask the commissioner for the current code.
- **"This league is full."** — the commissioner needs to upgrade the league's season pass.
- **"This league's season pass has expired."** — the commissioner needs to renew it.
- You can be in several leagues and switch between them in the Leagues panel.
- Leaving: "Leave [league]" and confirm. Their picks in that league are removed; they can rejoin with
  the code. A commissioner must hand off the role before leaving.

## 7. Picks

- Tournaments: The Players, the Masters, PGA Championship, U.S. Open and The Open.
- Pick **6 golfers under a $50,000 salary cap**. Salaries are based on odds to win. All 6 count. You
  can pick the same golfer in more than one tournament.
- Picks open Monday of tournament week and lock at the **first Round 1 tee time on Thursday**. The
  lock time is the same for every league; commissioners can't change it (only Golf Majors Pool can,
  e.g. for a weather delay). Don't tell customers to ask their commissioner about the lock time.
- Picks can be changed as often as you like until they lock.
- Other members can't see your picks until the tournament starts.
- **Missed the deadline:** the app can't accept picks after the lock, but the commissioner can enter
  them for you (Member Management → Manage or Submit Picks). Point them to their commissioner.
- **Which tournaments a league plays:** every league plays all five unless:
  - **Started mid-season:** a league created after a tournament's picks locked doesn't play that
    tournament that season (or anything in an earlier season). Its tab shows "Not part of <League>'s
    <year> season — your league started with <first event>", and those events show "—" in Season
    Standings. This is fixed; it can't be added back by the commissioner.
  - **Skipped:** every tournament is "Playing" by default. The commissioner can switch one to
    "Skipped" for the season (Admin → Tournaments This Season, also the "Tournaments this season"
    row of the Get ready checklist), and back, any time **before its picks lock**. After the lock
    it's fixed. A skipped tournament's tab is dimmed and shows a "Skipped" card when tapped; the app
    opens on the next tournament the league plays instead.
  - A skipped / before-start tournament has no picks ("<League> isn't playing <event> this season"
    when someone tries), no entry fee, no reminders or notifications for that league, and doesn't
    count in Season Standings, the season championship or the Hall of Champions. The season is
    complete after the last tournament the league plays.
  - Picks saved before a tournament was skipped are kept but don't count; they come back if it's
    un-skipped before the lock.
  - Wrong tournament skipped after the lock, or a league wants an earlier event added back: escalate
    (only Golf Majors Pool can change it after the lock).
- **Joined mid-season:** a member who joined after a tournament's picks locked shows "—" ("Joined
  after this event") for it in Season Standings, not a 0; their season total is just what they played.
  They still count toward the season pool's pot like everyone else in the standings.
- **Withdrawn / disqualified golfer:** no substitutions after the lock. The golfer keeps the points
  they earned before withdrawing; the missed-cut penalty (−10) does not apply to a withdrawal.

## 8. Scoring

Per hole: triple bogey or worse −5, double bogey −3, bogey −1, par +0.5, birdie +3, eagle +8,
hole-in-one +10, albatross +13.

Bonuses: 3 birdies in a row +4, bogey-free round +5, low round of the tournament +6, leader after
Round 1, 2 or 3 +5 each.

Finish: 1st 40, 2nd 25, 3rd 20, 4th 18, 5th 16, 6th 14, 7th 12, 8th 10, 9th 9, 10th 8, 11–15th 7,
16–20th 6, 21–25th 5, 26–30th 3, 31–40th 1. Missed cut −10.

Ties, in order: (1) closest prediction of the champion's 4-round total, (2) had the champion,
(3) fewest missed cuts, (4) compare best golfer, then second best, and so on.

The full scoring table is on the Details tab in the app. Scores update automatically during play. The
commissioner has the final say on their league's standings, tiebreaks and payouts.

If someone says a score is wrong: ask which golfer, which hole/round, and what they expected. If it
looks like a real data problem, escalate.

## 9. Entry fees & Venmo

- **Golf Majors Pool never holds or moves money.** Entry fees and winnings go directly between members
  and the commissioner. We can't refund or chase entry fees — that's between members and the commissioner.
- Each league chooses Venmo or "Another way" to collect fees (commissioners can change it in Admin →
  Entry Fees).
- With Venmo on, "Submit & Pay" opens Venmo with the fee filled in. The commissioner confirms it came
  through in the Entry Fee Tracker.
- No Venmo? Tap "I don't use Venmo" — they won't be asked again, and can tap "I already paid" once
  they've paid the commissioner another way.

## 10. League season pass (commissioners)

- A one-time purchase per league per season, bought in the iPhone app (Apple In-App Purchase).
  **Nothing renews automatically.** It can't be bought on the website.
- Prices by league size: up to 6 members $8.99 · 12 $24.99 · 25 $49.99 · 50 $79.99 · 100 $99.99.
  Upgrading to a bigger size costs only the difference.
- A season runs from The Players through The Open; a new season starts September 1 (a pass bought in
  September or later covers the next season).
- If it expires, members can't make picks or join until it's renewed. Reminders go out by push and email.
- Promo codes: "Have a promo code?" on the purchase screen (App Store offer codes).
- **"I paid but it didn't apply":** reopen the purchase screen — an interrupted purchase is saved as an
  "unused pass"; tap "Use". If that doesn't work, escalate.
- **Refunds:** Apple handles refunds (reportaproblem.apple.com). Always escalate refund emails.
- Some commissioners cover the pass by taking a little out of each pot — that's their choice.

## 11. The app

- iPhone app plus the website golfmajorspool.com (works the same in any browser, including Android).
- **No Android app yet** — Android users should use golfmajorspool.com in their browser.
- Updates to the app arrive automatically in the background and apply the next time it's opened. If
  something looks out of date, fully close the app and reopen it.
- **Notifications (iPhone):** turned on from the "Turn on notifications" card in the app. To turn them
  off, go to iPhone Settings → Notifications → Golf Majors Pool. Notifications we send: picks open
  (Monday), a reminder the evening before lock if you haven't picked, picks lock soon, your golfer takes
  the lead, you're in / out of the money, tournament final, you've been paid, messages from your
  commissioner. Commissioners also get "[member] submitted picks" and a last-call summary.
- **Season reminders for commissioners (push + email, mid-morning US time):**
  - *Renew:* a league that hasn't renewed its season pass gets reminders when the season starts
    (Sept 1), about 3 weeks before The Players, and the week of each major still to come.
  - *Set up your pool:* a league that is active for the season (renewed, or free founder league) but
    whose "Get ready" checklist in Admin isn't done: season-long pool yes/no for this season, entry
    fees plus how members pay (Venmo or a payment note), and a payout plan. A league with no entry
    fees counts as a free league: only the season-long pool question is needed. Sent about 4 weeks before
    The Players, again in the last 10 days before it, and once in the week before the next major for a
    league still not set up after The Players. At most three a season, never more than one reminder
    a day per commissioner (renewal goes first), and they stop as soon as the checklist is done. The
    message names exactly what's left. A league with no other members that didn't play last season
    gets a single email a season and no push. There's no separate opt-out: finishing setup stops
    them (push can be turned off in iPhone Settings). Escalate anyone who wants the emails stopped.
- Crash or bug: ask for iPhone model, iOS version, what they tapped, and a screenshot. Draft a thank-you
  and investigate (see §1.5).

## 12. Commissioners

Point commissioners to the Commissioner Guide in the app (Admin). Key points:
- Before the season: the "Get ready" checklist in Admin (season pass, entry fees, payment method,
  payouts, invites). Suggested setup: $30 per tournament, top 3 paid.
- Tournament week: "Message Your Pool" on Monday; the Entry Fee Tracker shows who's in and paid;
  late picks via Member Management.
- After it's final: "Pay Winners"; results save to Past Results; season standings in Reports.
- Not playing a tournament (e.g. The Open)? Admin → "Tournaments This Season" → Skipped, before its picks
  lock. See §7 "Which tournaments a league plays".
- New join code: generate one in the league panel — old codes and links stop working, current members
  are unaffected.
- Step down: Member Management → the member → "Make Commissioner".
- Creating a new league is not open to everyone yet ("Creating new leagues opens soon.").
- League names are unique across the app (ignoring capitals and extra spaces). "A league with that
  name already exists. Please choose a different name." → pick another name.

## 13. Legal

- Terms: https://golfmajorspool.com/terms.html · Privacy: https://golfmajorspool.com/privacy.html
- Operated by Tucker App Studio LLC. Users must be 18+, and are responsible for making sure pools are
  legal where they live. Any legal or privacy question → escalate.
