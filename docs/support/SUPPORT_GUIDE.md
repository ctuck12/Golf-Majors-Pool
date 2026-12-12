# Golf Majors Pool — Support Guide
<!-- guide-synced-through: 6f25f21 2026-12-11 -->

This is the playbook the support agent reads before drafting any reply. It describes what the app
actually does today. **When the app changes, update this file in the same change.** A nightly sync
(`GUIDE_SYNC.md`) catches anything missed; the marker above is the last commit it checked.

Support inbox: hello@, help@ and support@golfmajorspool.com all arrive in Clayton's Gmail. Replies go out
from the address the customer wrote to, with that address's Golf Majors Pool signature (added
automatically — never write a signature or sign-off name in the reply).

---

## 1. How the agent works

The step-by-step run instructions are in `docs/support/AGENT.md`. In short: the agent answers
on its own when this guide covers the question, fixes the few things it safely can (§16), and hands
everything in §4 to Clayton.

## 2. Categories

| Category | Examples |
|---|---|
| Account | can't sign in, sign-in paused, reset password, verification code, change email/phone, delete account |
| Joining | join code doesn't work, league full, pass expired, can't find league, switch leagues, leave |
| Picks | how picks work, deadline, edit picks, missed deadline, withdrawn golfer, tiebreaker |
| Scoring | points look wrong, tiebreaks, leaderboard not updating, round leader bonus |
| Payments | entry fees, Venmo, "I don't use Venmo", who holds the money, paying winners |
| Season pass | buying, price, upgrade, promo code, refund, "unused pass" |
| App | download, Android, notifications, app not updating, crash |
| Commissioner | running a league, transferring commissioner, invites, payouts, season pool, messaging |
| Reports | Season Standings, Hall of Champions, Past Results, pick history |
| Feedback | feature requests, praise, complaints |
| Spam | sales pitches, SEO offers, unrelated — label only, no draft |

## 3. Tone

- Friendly, short, plain English. Golf buddies, not a bank. 3–6 sentences is usually right.
- Answer the actual question first, then any steps as a short numbered list.
- Use the app's real button names in quotes ("Join a league", "Forgot Password?").
- Thank people for bug reports and feature ideas; never promise a date for a fix or feature.
- Write as "we" — the Golf Majors Pool team. End with a short closing line ("Hope that helps!") and
  no name; the signature is added automatically.
- Start with "Hi <first name>," when the customer's name is clear, otherwise "Hi there,".
- Several questions in one email: answer each one, in the order asked, with a short bold lead-in
  ("<b>Your picks:</b> …") so nothing gets lost.

## 4. Always escalate to Clayton (never auto-send)

- Refunds only when the customer is angry, claims fraud or an unauthorized charge, or paid some way
  other than the App Store. Ordinary refund requests get the Apple answer in §10.
- Money disputes between members or with a commissioner (the app never holds money — see §9).
- Account deletion, an email change, a commissioner hand-over or applying a pass asked by someone
  who isn't a verified sender, or refused by the agent's action twice (§16).
- An email change when they can no longer get into the old inbox (the confirm link goes there).
- A league whose commissioner is missing or not answering, when a member wants the role.
- Requests to move picks, scores, standings, payouts or entry-fee marks on someone's say-so (the
  commissioner or Clayton decides; see AGENT.md "What the agent never does").
- A season pass that still didn't apply after "Use" and the agent's purchase check (§10, §16).
- Anything that looks suspicious (pressure, a story that doesn't match the lookup, asks to send a
  link somewhere else).
- Anything legal, privacy/data requests, press, partnerships, or threats.
- Scoring that looks genuinely wrong for a live tournament (possible data issue).
- Anyone angry, or a third email in the same thread without resolution.
- A sign-in pause that support already lifted twice in 24 hours (the action refuses a third time).
- Anything this guide doesn't cover.

## 5. Account

**Signing up:** "Create account" (on the sign-in screen tap "or sign up"): first and last name, email,
a password of 8+ characters, and a mobile number (optional: "Mobile number (optional)"). The league code ("League code (optional)")
can be entered here or later. We email a 6-digit verification code; a new code can be requested once a
minute. Email must be verified before saving picks or creating a league. By signing up they accept the
Terms and Privacy Policy and confirm they're 18 or older.

**The "Check your email" screen** (after sign-up, or when signing in to an unconfirmed account):
enter the 6-digit code and tap "Verify email". "Resend code" sends a new one (once a minute). The code
is good for 30 minutes and allows 5 wrong tries. "Use a different email" signs out so they can start
over with another address. An account a commissioner created for someone (Member Management → "Add
Member") gets its code the first time that person signs in. The welcome popup and tips wait until the
email is confirmed.

**Can't sign in:**
- Check the email address for typos. Passwords are at least 8 characters.
- "Email or password is incorrect." covers both a wrong password and an email with no account. If
  they're sure of the address, it's the password: use "Forgot Password?". If they may have signed up
  with another address, ask them to try it.
- After 10 failed attempts in 15 minutes for one email (or 30 from one network), sign-in is paused:
  "Too many sign-in attempts. Wait 15 minutes, or use "Forgot password" to reset it." Waiting 15
  minutes always works. The agent can also lift the pause (§16) if the sender owns the account.
- Sessions last 30 days and renew while you use the app.

**Forgot password:** on the sign-in screen tap "Forgot Password?", enter the email, tap "Continue".
We email a 6-digit code and a link, both good for 1 hour. On the "Check your inbox" screen they type
the code and tap "Continue" (or tap the link in the email), then enter a new password (8+ characters)
and tap "Update Password"; they're signed in and signed out everywhere else. "Resend email" (after a
short countdown) sends a fresh code — only the newest code works. Check spam/promotions if it doesn't
arrive. We send the same message whether or not the account exists, so if nothing arrives they may
have signed up with a different email ("try another address"). The agent can send the reset email to
the account's own address (§16).

**Changing details (signed in):** tap the person icon in the header to open the account menu.
- "Settings" → "Change password" (new password, 8+ characters, "Save password"), "Display name"
  ("Save name", 2+ characters), "Mobile number" or "Delete account".
- "Venmo" → their Venmo username (only shown when their league uses Venmo).
- "Leagues" → switch, join, invite, leave (or, for commissioners, "Delete League").
- "Contact us" → opens an email to support with their support reference.
- "Privacy Policy" and "Terms of Use" links sit under "Sign out", with a small line below them saying the app is not affiliated with or endorsed by the PGA TOUR, the Masters, the PGA of America, the USGA or The R&A (the Terms of Use say the same under "Scores and data"). If someone asks whether we're official or connected to a tour or tournament: no, it's an independent app.
- Mobile number: optional. Entered at sign-up, or later in account menu → "Settings" → "Mobile number"
  (add, change or "Remove"). Accounts a commissioner added without one see the "Add your mobile number"
  screen once ("Skip for now" stops it). Only commissioners of their leagues see it.
- **Email can't be changed in the app.** If they write from the address they sign in with, the agent
  starts the change (`request-email-change`, §16): we email a link to their **current** address; they
  open it and tap "Email me the code"; we send a 6-digit code to the **new** address; they enter it on
  the same page and tap "Change my email". The new address is then their sign-in email (already
  confirmed), the password stays the same, they're signed out on every device and sign in again with
  the new address, and the old address gets a notice that it changed. The link lasts 24 hours, the
  code 30 minutes ("Send a new code" on the page sends another). If the new address already has an
  account, it can't be moved onto this one (they may have signed up twice). **Can't get into the old
  inbox any more** → escalate (Clayton checks who they are first).

**Delete account:** account menu → "Settings" → "Delete account" → type DELETE → "Delete forever" →
a "Delete your account?" pop-up → "Delete forever". This removes the account and its picks in every
league. A league where they're the only member is deleted with the account (the screen names it). If
they're the only commissioner of a league that has other members, the screen says so and offers a
checkbox, "Also delete <league> for all N members"; "Delete forever" stays off until they tick it.
Their other choice is to make someone else commissioner first (Member Management → the member → "Make
commissioner" → confirm). The original Golf Majors Pool league and the App Review demo league can't
be deleted this way: there they must hand over the role. (Other "Free for life" leagues can be deleted.)
Once an account is deleted, its email is free: they (or anyone) can create a new account with it
straight away. If they ask us to do it instead and write from the address they sign in with, the agent sends
a confirmation link (`request-account-deletion`, §16): they open it and tap "Delete my account" within
24 hours. The emailed link never deletes a league with other members: the commissioner hands over
first (the agent can send a hand-over link, §12) or deletes the account in the app, where they can
choose to delete the league too.

**Signing out:** every "Sign out" button asks first ("Sign out?" → "Sign out"). Signing out always
lands on the Sign in screen (not Create account).

**Support page:** golfmajorspool.com/support.html (common questions + the support email).

**Commissioner Hub footer buttons:** the "Contact us" and "Sign out" buttons at the bottom of the Commissioner Hub have black words, and their round icons match the main header color of the upcoming/current tournament (the same color as the Hub's card icons). The founder league keeps navy.

**Emails from the app:** the "Contact us" button (account menu, and the bottom of the Commissioner Hub)
opens an email with the subject "Golf Majors Pool Help" ending in one line, `Support Reference: GMP-XXXXXX`.
That code is the person's account; AGENT.md explains how to look it up.

**Didn't get the verification code:** check spam/promotions, then tap "Resend code" (once a minute).
The agent can also send a new code to the account's own address (§16).

## 6. Joining a league

- Join by entering the code under account menu → "Leagues" → "Join a league" (a tile under "More
  leagues", "Have a code?") → "Join League", or by opening the invite link the commissioner sent
  (`golfmajorspool.com/?join=CODE`). New users can enter the code while creating their account.
- **"That pool join code was not recognized."** — the code is wrong or the commissioner made a new
  one (old codes stop working). Ask the commissioner for the current code or link.
- **"Enter a pool join code."** — the box was empty.
- **"This league is full. Ask your commissioner to upgrade their plan."** — the commissioner needs to
  upgrade the league's season pass ("Upgrade member limit").
- **"This league's season pass has expired. Ask your commissioner to renew it."** — the commissioner
  needs to renew it.
- You can be in several leagues. Account menu → "Leagues" lists "Your leagues" with "Switch" next to
  each; the app shows one league at a time.
- Leaving: account menu → "Leagues" → "Leave League" at the bottom → a "Leave <league>?" pop-up →
  "Leave league". Their picks in
  that league are removed; they can rejoin with the code. A commissioner must hand off the role
  first ("You're the commissioner of <league>. Make another member commissioner before leaving.").
- **Deleting a league (commissioners):** account menu → "Leagues" (or the "Leagues" button on the Commish tab's "Viewing league" card)
  → "Delete League", the red button at the bottom of the panel → a "Delete this league?" pop-up that
  names the league being viewed → "Delete League". The pop-up has a checkbox, "Also delete my account"
  (not shown in the app admin's view of someone else's league): ticked, their account is deleted in the
  same step and they land on Sign in. It deletes the
  league for everyone: every pick, standing, payout and message in it. Members keep their accounts, but
  are signed out straight away (an open app goes to Sign in within about a minute). The next time they
  sign in, a "Your league was deleted" pop-up names the league; they move to another league they're in,
  or see the join/create screen if they have none. A paid season
  pass is not refunded. The original Golf Majors Pool league can't be deleted, and the App Review demo
  league can only be deleted by the app admin; any other league can, "Free for life" ones included.
- **Deleting the only commissioner in Member Management** (themselves, or anyone when the app admin
  does it): the "Delete <name>?" (or "Remove yourself from <league>?") pop-up has a checkbox, "Also
  delete <league> for all N members" (ticked to start with when they're the only member). Ticked, the
  red button says "Delete League" and the league is deleted as above. Not ticked, the league stays and
  the member who's been in it longest becomes commissioner (a league with no one left in it stays
  empty). Either way, an account that's in no other league is deleted; someone who removes themselves
  that way is signed out.
- **App admin (Clayton):** Commish → App admin tools → "All Leagues". Each league, when opened, has
  "Delete <league>" at the bottom (any league but the original Golf Majors Pool league), and each member
  in its list has a trash can that deletes that person's account. "Delete an account" at the top finds
  any account by email. Every delete asks in a pop-up first. An account that is the only commissioner
  of a league with other members can't be deleted until that league gets a new commissioner ("Make
  commissioner" in the same card) or is deleted. A league only that person is in goes with the account.
  The admin can also delete a league they've opened from the Leagues panel, like a commissioner. In
  whatever league the admin is viewing, they get every commissioner tool, even in a league they've
  joined as a regular member (so they also see members' picks before the lock there, as a commissioner does).
- Can't find their league after signing in: they may have used a different email for it, or they
  were removed by the commissioner. Look them up (AGENT.md) before answering.

## 7. Picks

- Tournaments: The Players, the Masters, PGA Championship, U.S. Open and The Open.
- Pick **6 golfers under a $50,000 salary cap**. Salaries are based on odds to win. All 6 count. You
  can pick the same golfer in more than one tournament.
- **Where:** the "My Entry" tab → "Manage Entry" → "Make Picks" (or "Edit Picks" once submitted).
  The pick sheet is headed "<tournament> Tournament Field" without a leading "The" outside the founder
  league (e.g. "Players Championship Tournament Field"; the U.S. Open says "The U.S. Open"), with the
  same art as that tournament's pre-tournament Standings card on the right. The PGA's course shows as
  "PGA Frisco" there.
  Tap the plus sign to add a golfer and the minus sign to remove one; "Remaining Salary" shows what's
  left. Enter the tiebreaker (a 3-digit number: the winner's 4-round total strokes, e.g. 278; the box
  shows the course par as a hint), then "Submit Roster" → "Confirm Your Roster" → "Submit" (or
  "Submit & Pay" in Venmo leagues with an entry fee, which then opens Venmo). "View Pick History"
  shows earlier submissions; "Rename Entry" changes the name shown on the standings.
- Picks open Monday of tournament week, once the field and salaries are set (before that the Standings
  card says picks can't be entered until the field is finalized). They lock at the **first Round 1
  tee time on Thursday**. The lock time is the same for every league; commissioners can't change it
  (only Golf Majors Pool can, e.g. for a weather delay). Don't tell customers to ask their commissioner
  about the lock time. For dates and times, read `app/lib/tournament-config.ts` (lockAtUtc) and
  convert to Eastern time.
- Picks can be changed as often as you like until they lock.
- Other members can't see your picks until the tournament starts ("Picks are hidden until this
  tournament begins.").
- **Missed the deadline:** the app can't accept picks after the lock ("Picks are locked for this
  tournament."), but the commissioner can enter them for you (Member Management → the member →
  "Manage or submit picks", works after the lock too). Point them to their commissioner. The agent
  never enters or changes picks.
- **Which tournaments a league plays:** every league plays all five unless:
  - **Started mid-season:** a league created after a tournament's picks locked doesn't play that
    tournament that season (or anything in an earlier season). Its tab keeps its normal colors (only
    skipped tournaments are dimmed); tapped, it shows "Not part of <League>'s
    <year> season — your league started with <first event>", and those events show "—" in Season
    Standings. This is fixed; it can't be added back by the commissioner.
  - **Skipped:** every tournament is "Playing" by default. The commissioner can switch one to
    "Skipped" for the season (Admin → Tournaments This Season, also the "Tournaments this season"
    row of the Get ready checklist), and back, any time **before its picks lock**. After the lock
    it's fixed. A skipped tournament's tab is dimmed and shows a "Skipped" card when tapped; the app
    opens on the next tournament the league plays instead.
  - The card's badge reads "Skipped · <year>" or "Missed · <year>" (started mid-season).
  - A skipped / missed tournament has no picks ("<League> isn't playing <event> this season"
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

**Errors when saving picks:**
- "Confirm your email first. Enter the code we emailed you." → verify the email (§5); the agent can
  resend the code.
- "This league's season pass has expired. Your commissioner can renew it in the app." → §10.
- "Picks are locked for this tournament." → past the lock; see "Missed the deadline".
- "Roster must include exactly 6 valid golfers." → they have fewer than 6 (or a golfer not in this
  week's field).
- "You're viewing this league as the app admin…" → only Clayton sees this.

## 8. Scoring

Per hole: triple bogey or worse −5, double bogey −3, bogey −1, par +0.5, birdie +3, eagle +8,
hole-in-one +10, albatross +13.

Bonuses: 3 birdies in a row +4, bogey-free round +5, low round of the tournament +6, leader after
Round 1, 2 or 3 +5 each.

Finish: 1st 40, 2nd 25, 3rd 20, 4th 18, 5th 16, 6th 14, 7th 12, 8th 10, 9th 9, 10th 8, 11–15th 7,
16–20th 6, 21–25th 5, 26–30th 3, 31–40th 1. Missed cut −10.

Ties, in order: (1) closest prediction of the champion's 4-round total, (2) had the champion,
(3) fewest missed cuts, (4) compare best golfer, then second best, and so on. ("Tiebreaker Rules" in
the app explains each step.)

The full scoring table is on the Details tab in the app ("Scoring System"); "Bonus Points" and "Final
Results" on the Standings tab break points down. Scores update automatically during play; the leaderboard
can switch between "Picked Only" and "Full Leaderboard". Cut lines (the ⓘ next to "Leaderboard"): The Players top 65
& ties, the Masters top 50 & ties, PGA Championship top 70 & ties, U.S. Open top 60 & ties, The Open
top 70 & ties. The commissioner has the final say on their league's standings, tiebreaks and payouts.

If someone says a score is wrong: ask which golfer, which hole/round, and what they expected. If it
looks like a real data problem, escalate. Round leader bonuses and player WD/DQ status are fixed by
Golf Majors Pool for every league at once, not by commissioners.

## 9. Entry fees & Venmo

- **Golf Majors Pool never holds or moves money.** Entry fees and winnings go directly between members
  and the commissioner. We can't refund or chase entry fees — that's between members and the commissioner.
- Each league chooses Venmo or "Another way" to collect fees (commissioners can change it in the
  Commish tab → "Entry Fees", the "Use Venmo in this league" switch).
- In "Entry Fees", the switch flips right away. With Venmo on, the "How members pay you" box is
  cleared and grayed out (turn Venmo off to type in it). The "Entry fees & how members pay" setup step
  counts as done only when: Venmo on → the commissioner has added their Venmo; Venmo off → they've
  typed how members pay and tapped Save. The popup shows a yellow reminder until then.
- With Venmo on, "Submit & Pay" opens Venmo with the fee filled in. The commissioner confirms it came
  through in the "Entry Fee Tracker".
- No Venmo? Tap "I don't use Venmo" — they won't be asked again, and can tap "I already paid" once
  they've paid the commissioner another way (it asks "How did you pay?"). "Undo" takes it back.
- The Details tab shows each tournament's entry fee, how the pot is paid, and how to pay ("How to pay:
  <the commissioner's note>" in non-Venmo leagues).
- Entry fee labels a commissioner sees in the tracker: "Paid", "Sent on Venmo", "Says paid · <method>",
  "No Venmo · collect", "Not paid yet". Only the commissioner can confirm a payment; a member's "I
  already paid" can't undo a confirmation.
- Venmo username errors: "That doesn't look like a Venmo username. It's the @name on your Venmo profile,
  like @Jane-Smith-12." → in Venmo tap "Me"; the @name is under their photo.
- Winnings: the commissioner pays from "Pay Winners" on the Standings tab (Venmo leagues) or marks
  winners paid ("Mark Winners Paid"). Members get a "You've been paid 💸" notification.

## 10. League season pass (commissioners)

- A one-time purchase per league per season, bought in the iPhone app (Apple In-App Purchase).
  **Nothing renews automatically.** It can't be bought on the website (the website says "New league
  passes are bought in the Golf Majors Pool iPhone app").
- Prices by league size: up to 6 members $8.99 · 12 $24.99 · 25 $49.99 · 50 $79.99 · 100 $99.99.
  Upgrading to a bigger size costs only the difference.
- **The commissioner gets the pass cost back** (leagues with entry fees): it comes out of the
  tournament pots evenly, before winners are paid, rounded up to whole dollars, split over only the
  tournaments the league plays this season (skip The Players → split 4 ways, not 5). Every payout
  amount already takes it out. If a pot is too small for its share, the rest comes out of the next
  tournament. A pass bought mid-season is split over the tournaments that haven't locked yet.
  Commissioners see the plan ("Your season pass is paid back to you", with each tournament's share)
  in Commish → "Entry Fees" and "Payouts", and the purchase screen says so before they buy. Members
  don't see it.
- A season runs from The Players through The Open; a new season starts September 1 (a pass bought in
  September or later covers the next season).
- If it expires, members can't make picks or join until it's renewed. Members see "<league>'s season
  pass has expired. Your commissioner can renew it in the app."; the commissioner sees a "Renew" button.
  Reminders go out by push and email.
- Where: account menu → "Leagues" → "This league's plan" → "Renew for this season" or "Upgrade member
  limit", then "Pay and renew" / "Pay and upgrade". Commish tab "Get ready" checklist → "Renew for <season>".
- Promo codes: "Have a promo code?" on the purchase screen (App Store offer codes). Once Apple confirms
  it, the pass appears above; tap "Use".
- **"I paid but it didn't apply":** reopen the purchase screen (signed in as the account that paid) — an
  interrupted purchase is saved under "You have an unused pass"; tap "Use". The agent can check what
  the account has paid for (§16). If it still won't apply, escalate.
- **Pass errors, explained:**
  - "We couldn't confirm that purchase yet. Wait a moment and try again; you won't be charged twice." → wait a minute and tap "Use" again.
  - "This league is already paid for the <season> season." → nothing to do; to grow it use "Upgrade member limit".
  - "This league has N members; choose a pass for at least that many." → pick a bigger size.
  - "This league's pass has expired. Renew it for the <season> season instead." → renew, not upgrade.
  - "This league is on the <size> plan; choose an upgrade from that plan." → pick the upgrade that starts from their current size.
  - "Only a commissioner can buy passes for this league." → only the commissioner buys.
  - "This is a founder league: it is free and has no member limit." → nothing to buy.
  - "In-app purchases aren't set up yet." → escalate (server problem).
- **Applying an unused pass for them:** if the commissioner would rather we do it, the agent sends a
  confirmation link (`request-apply-pass`, §16) to renew or upgrade their league with the unused pass;
  they open it and tap "Use the pass". If they run several leagues or have several passes, ask which
  one first. Using a pass to **create** a new league is only done in the app.
- **Refunds:** season passes are bought through Apple, and **Apple decides refunds**, not us: we
  can't see their card or issue money back. Answer (don't escalate) with: request it at
  reportaproblem.apple.com → sign in with their Apple ID → "I'd like to" → "Request a refund" → pick
  the Golf Majors Pool purchase and a reason; Apple usually replies within a day or two (by email).
  If they haven't used the pass, mention they can still use it instead ("Use" on the purchase screen).
  Escalate only if they're angry, say the charge was fraud or not theirs, or paid some way other than
  the App Store.
- Some commissioners cover the pass by taking a little out of each pot — that's their choice (the Details
  tab then shows the share taken from each pot).

## 11. The app

- iPhone app plus the website golfmajorspool.com (works the same in any browser, including Android).
- **No Android app yet** — Android users should use golfmajorspool.com in their browser.
- Tabs: "Standings", "My Entry", "Details", "Reports", and for commissioners "Commish" (the
  Commissioner Hub; called "Admin" in the founder league).
- Tournament names (the tournament tabs, the "[Tournament] Leaderboard" heading in Standings, the name
  above Make/Edit Picks, Commish "Pick Submissions", the entry-fee line in Details, the tournament
  picked in a report's Tournament box and the event titles in Pool Member Pick History, Season Standings,
  Hall of Champions and the popups) all use the same lettering as the tournament tabs, in each major's
  colour (THE PLAYERS, USOPEN, THE OPEN; MASTERS and PGA as our own drawn lettering in green and gold;
  inside a sentence THE OPEN is on one line) in every league except the founder
  league, which shows the official lettering. Nothing is missing if a member sees text instead of logos.
- The Standings card for each tournament shows that major's trophy (from the Golf Majors Pool logo; the
  Masters' is the silver clubhouse, The Players' is the gold golfer) in every league except the founder
  league, which shows the original tournament emblems.
- The first time someone opens the app (after confirming their email) they see a "Welcome to GMP!" popup
  offering the video and the tips.
- **Tips** are small pop-ups pointing at a feature the first time it's on screen, one at a time ("Got
  it" or "Turn off tips"; tapping the button the tip points at also counts as "Got it", so it won't
  come back). A tip sits next to its button and scrolls with the page; it never dims, covers or
  locks the screen, so the app works normally while it's up (inside a pop-up that's scrolling, it
  steps aside until the scrolling stops). On the Details tab, "Turn off app tips" / "Show app tips again" (shown once tips are off)
  switches them; "Show app tips again" starts every tip over.
- **Commissioner tour:** the first time a commissioner opens the Commish tab, tips for their main
  tools (Message Your Pool, the Leagues button, Entry Fees, Entry Fee Tracker, Payouts, Commissioner
  Guide) show one at a time with "x of N", "Next" (scrolls to the next one) and "Skip tour". Like all
  tips, they never dim or lock the screen. "Skip tour" ends the tour for good, and so do "Turn off
  tips", "No thanks" on the welcome card, and "Turn off app tips" (Details). "Show app tips again"
  brings everything back. If a commissioner says their screen froze or went dark with a tip, they're
  on an old version: fully close and reopen the app.
- Updates to the app arrive automatically in the background. If the newest version finishes downloading
  in the first few seconds after the app opens, the app switches to it right away (the screen reloads
  once); otherwise it applies the next time the app is reopened. A fresh install from the App Store
  starts on the screens in that App Store version and updates the same way. If something looks out of
  date, fully close the app and reopen it (once or twice).
- **Notifications (iPhone):** the first time someone is in the app after confirming their email, a
  "Stay in the loop" pop-up (GMP logo top right) asks: "Turn on notifications" shows iPhone's Allow prompt, "Not now"
  skips it (the welcome pop-up comes after). Anyone who skipped sees a "Turn on notifications" card
  on the main screen ("Turn on"). Apple shows its Allow prompt only once, so if they tapped "Don't
  Allow" or dismissed the card, turn them on in iPhone Settings →
  Notifications → Golf Majors Pool. To turn them off, same place. Notifications we send: picks open
  (Monday), a reminder the evening before lock if you haven't picked, picks lock soon, your golfer takes
  the lead, you're in / out of the money, tournament final, you've been paid, messages from your
  commissioner (Pool Announcement). Commissioners also get "[member] submitted their picks" and a
  last-call summary. The lookup's `notificationDevices` says how many iPhones are registered for the
  account (0 = notifications aren't on for any device).
- Website: no push notifications; email is used for codes, resets, and renewal and setup reminders.
- **Season reminders for commissioners (push + email, mid-morning US time):**
  - *Renew:* a league that hasn't renewed its season pass gets reminders about
    3 weeks before The Players (or the league's first tournament), and the week of each major still
    to come. Nothing is sent in the fall.
  - *Set up your pool:* a league that is active for the season (renewed, or free founder league) but
    whose "Get ready" checklist in Admin isn't done: season-long pool yes/no for this season, entry
    fees plus how members pay (Venmo on with their Venmo added, or Venmo off with a payment note), and a payout plan. A league with no entry
    fees counts as a free league: only the season-long pool question is needed. Sent about 4 weeks before
    The Players, again in the last 10 days before it, and once in the week before the next major for a
    league still not set up after The Players. At most three a season, never more than one reminder
    a day per commissioner (renewal goes first), and they stop as soon as the checklist is done. The
    message names exactly what's left. A league with no other members that didn't play last season
    gets a single email a season and no push. There's no separate opt-out: finishing setup stops
    them (push can be turned off in iPhone Settings). Escalate anyone who wants the emails stopped.
- Crash or bug: ask for iPhone model, iOS version, what they tapped, and a screenshot. Draft a thank-you
  and investigate (AGENT.md "Bug reports").

## 12. Commissioners

Point commissioners to the "Commissioner Guide" tile at the top of the Commish tab. The tiles:
- "Member Management" — everyone in the league. Tap a member's pencil: under Profile, "Display name"
  and Venmo; under Picks, "Manage or submit picks" (works after the lock) and "Clear picks"; under
  Membership, "Make commissioner" and "Delete member" (removes them from the league; an account in no
  other league is deleted). Make commissioner, Delete member and Clear picks each ask "Are you sure?"
  in a popup first.
- "Add Member" (top right of Member Management) — opens an "Add a member" popup to make an account for
  someone who won't sign up themselves, so the commissioner can enter their picks. Name, email and
  password (8+ characters) are required; the commissioner shares the email and password with them.
  Mobile and Venmo are optional (Venmo only shows in leagues with Venmo on). Errors appear in red in
  the popup; on success it closes and shows "Member added." A person added without a mobile number is
  asked for one the first time they open the app.
- The "Leagues" button on the "Viewing league" card at the top (there's no separate Invite & Leagues
  tool any more) opens the Leagues panel: switch leagues, the league code with "Copy invite link" and
  "New code" side by side, join or create a league, and "Delete League". "Copy invite link" copies four
  lines: "Golf Majors Pool", the download link (golfmajorspool.com/download), "League Code: <code>" and
  "League Name: <league>".
- "Message Your Pool" — the tournament-week text ("Picks are open" / "Last call ⏰"), as a group text,
  or one by one (texts only: no app notification from here; that's Pool Announcement). Both messages start "⛳ Golf Majors
  Pool" and end with "New? Create an account & join league", then "League Code: <code>" and "League
  Name: <league>" on their own lines. A one-by-one text also has "User: <their sign-in email>" on its
  own line (blank lines above and below) between the download link and "New?…"; the group text doesn't.
- "Pool Announcement" — a quick update to everyone (app notification + pop-up). Up to 3 per league per
  7 days ("You can send 3 announcements a week. Try again in a few days."). "No one else is in your
  league yet." → invite people first.
- "Entry Fees" — the fee per tournament (blank = no fee), Venmo on/off, and "How members pay you".
- "Entry Fee Tracker" — who has paid; "Mark paid" / mark unpaid.
- "Payouts" — how the pot is split (percentages, "the rest", or fixed amounts); exact amounts for one
  tournament override the plan.
  A blue "Recommended" box at the top of the plan editor has a "Use this plan" button that fills in our
  recommended split (the one the founder league plays): 3rd doubles their entry fee, 1st gets 70% of
  what's left, 2nd the rest, to the nearest $5. The commissioner still taps Save.
  Small pots: 1st is always paid the most. If the plan would pay a lower place more (e.g. 3rd
  "doubles their money" out of a 2-entry pot), the amounts move up so the biggest goes to 1st, and
  money for a place there weren't enough entries to fill goes to 1st. So 1 entry at $30 pays 1st $30;
  3 entries pay $60 / $20 / $10; from about 8 entries the plan pays exactly as written.
- "Season Pool" — an optional season-long buy-in and prize ("Yes, season pool" / "No, tournaments only").
- "Pay Winners" — after the tournament is final; also a button on the Standings tab (only the
  commissioner sees it).
- Look of these pop-ups (every league except the founder league): the header takes the upcoming
  tournament's color, the same as the main header (navy for THE PLAYERS and The Open, green for the
  Masters, gold for the PGA, red for the U.S. Open), and their main buttons (Save, Mark as paid,
  Send, Open group text) match it; Venmo buttons stay Venmo blue. A tournament name in a pop-up header (e.g. the
  Entry Fee Tracker's "THE PLAYERS · $30 entry") is in that tournament's tab lettering, in white. The
  Entry Fees pop-up lists each tournament in its tab lettering and color. Pay Winners no longer names
  the tournament in its header; each winner's "For:" line shows it in tab lettering, e.g.
  "THE PLAYERS 1st Place" (the Venmo note itself is still plain text, "Players Champ GMP 1st Place").

Key points:
- Before the season: the "Get ready" checklist at the top of the Commish tab (season pass, entry fees,
  payment method, payouts, invites). Suggested setup: $30 per tournament, top 3 paid (3rd doubles their
  money, 1st 70% of the rest, 2nd the remainder). The Commissioner Guide only describes it; the
  "Use this plan" button is in the Payouts pop-up, under "Payout plan (every tournament)", and the fee is set in Entry Fees.
- Tournament week: "Message Your Pool" on Monday; the Entry Fee Tracker shows who's in and paid;
  late picks via Member Management. Reminder emails (to members without picks, or with picks but
  unpaid) can go out once per kind every 6 hours ("A reminder went out in the last 6 hours. Try
  again later.").
- After it's final: "Pay Winners"; results save to Past Results (Reports → "Pool Standings History");
  season standings in Reports → "Season Standings"; winners in Reports → "Hall of Champions".
- Not playing a tournament (e.g. The Open)? Admin → "Tournaments This Season" → Skipped, before its picks
  lock. See §7 "Which tournaments a league plays".
- New join code: Leagues → "New code" opens a "Change league code" card with two tabs. "Random" starts on
  the current code and "Shuffle" puts up a new 6-character one (tap again for another); "Custom" lets them type their own (4–12 letters and
  numbers, shown in capitals, with a count like "7/12"). Then "Save code". Nothing changes, and the old code keeps working,
  until "Save code". Saving the code they already have shows "That's your current code" (tap Shuffle,
  or type a different one). The card warns "Once you save, <old code> and invites already sent stop
  working. Current members aren't affected." No two leagues can have the same code: a custom code in use
  gets "That code is taken by another league. Try a different one." (a random one that's taken is
  swapped for another automatically). A green "New code is live. Old link no longer works." shows for 5 seconds.
- Step down: Member Management → the member → "Make commissioner" → "Make commissioner" in the
  confirmation popup. "Every league has one commissioner. Hand the role to another member instead." means they
  tried to remove the role without handing it over. If the commissioner asks us to do it (from the
  address they sign in with), the agent sends them a confirmation link (`request-commissioner-handover`,
  §16); they open it and tap "Make <name> commissioner". The new commissioner must already be in the
  league, and gets an email (and an app notification) once it's done. A **member** asking to take over
  from a missing or silent commissioner → escalate.
- "That's the league's commissioner. Make another member commissioner before removing them." → can't
  delete the commissioner.
- Picks open/lock, the lock time, WD/DQ marks, round leaders and the winner's tiebreak score are set
  by Golf Majors Pool for every league ("Picks open and lock for every league at once, so only Golf
  Majors Pool can change them.").
- Creating a new league is not open to everyone yet ("Creating new leagues opens soon.").
- League names are unique across the app (ignoring capitals and extra spaces). "A league with that
  name already exists. Please choose a different name." → pick another name. Names are 3 to 60 characters.
- Payout and fee errors: "Enter entry fees between $0 and $10,000.", "Enter a season buy-in between $1
  and $10,000.", "Choose how <n> place is paid.", "Enter an amount for <n> place." — fix the value shown.

## 13. Reports

Reports tab, pick one from the menu: "Season Standings" (points from every major added up; with a
season pool, the pot and what each place wins), "Hall of Champions" (every winner in the league's
history, most titles first), "Player Pick Summary", "Pool Member Pick History", "Pool Member Pick
Summary", "Player Performance Summary", "Pool Standings History" (past results by tournament and year).
Past results are kept per league; a new member sees the league's history, not other leagues'.

## 14. Legal

- Terms: https://golfmajorspool.com/terms.html · Privacy: https://golfmajorspool.com/privacy.html
- Operated by Tucker App Studio LLC. Users must be 18+, and are responsible for making sure pools are
  legal where they live. Any legal or privacy question → escalate.

## 15. Error messages, explained (A–Z)

Customers often paste the exact message. Find it here; the section in brackets has the fix.

| Message | Meaning / what to tell them |
|---|---|
| A code was just sent. Wait a minute before asking for another. | Codes go out once a minute. Wait, then "Resend code". [§5] |
| A league with that name already exists. Please choose a different name. | League names are unique. [§12] |
| A reminder went out in the last 6 hours. Try again later. | Commissioner reminders are limited. [§12] |
| An account with that email already exists. | They already signed up: sign in, or "Forgot Password?". [§5] |
| Confirm your email first. Enter the code we emailed you. | Verify the email before saving picks. [§5, §16] |
| Creating new leagues opens soon. | League creation isn't open to everyone yet. [§12] |
| Email isn't set up yet. | Server problem → escalate. |
| Email or password is incorrect. | Wrong password, or no account with that email. [§5] |
| Enter a valid email address. | Typo in the email. |
| Enter a valid mobile number, like (555) 123-4567. | 10-digit US number, or +country code. The number is optional: leave the box empty instead. |
| Enter the 6-digit code from the email. | They typed fewer than 6 digits. |
| Enter your first and last name. / Enter your name (at least 2 characters). | Both names are required at sign-up. |
| Every league has one commissioner. Hand the role to another member instead. | [§12] |
| Password must be at least 8 characters. | Choose a longer password. |
| Picks are locked for this tournament. | Past the lock. [§7] |
| Picks open and lock for every league at once, so only Golf Majors Pool can change them. | [§12] |
| Roster must include exactly 6 valid golfers. | [§7] |
| That code has expired. Resend the code below for a new one. | Confirmation code older than 30 minutes. "Resend code". [§5] |
| That code has expired. Tap Resend email for a new one. | Reset code older than 1 hour. "Resend email". [§5] |
| That code isn't right. Check the email and try again. | Wrong digits, or an older code (only the newest works). |
| That doesn't look like a Venmo username… | [§9] |
| That pool join code was not recognized. | [§6] |
| This league is full. Ask your commissioner to upgrade their plan. | [§6, §10] |
| This league's season pass has expired. … | [§6, §10] |
| This reset link is invalid or has expired. Request a new one. | Links work once, for 1 hour. "Forgot Password?" again. [§5, §16] |
| Too many sign-in attempts. Wait 15 minutes, or use "Forgot password" to reset it. | Sign-in pause. [§5, §16] |
| Too many tries. Resend the code below for a new one. / Too many tries. Tap Resend email for a new code. | 5 wrong codes used it up; get a new one. |
| Type DELETE to confirm. | Account deletion needs the word DELETE. [§5] |
| We couldn't send the email right now. Please try again shortly. | Email provider hiccup. Try again in a few minutes. |
| You can send 3 announcements a week. Try again in a few days. | [§12] |
| You do not have access to commissioner tools. | Only the league's commissioner can do that. |
| You're not in that league. | They left or were removed; ask the commissioner for the code. |
| You're the commissioner of <league>. Make another member commissioner first / before leaving. | [§5, §6] |
| Season pass messages | See §10 "Pass errors, explained". |

## 16. Fixes the agent can make itself

These run through `/api/admin/support/actions/...` (AGENT.md has the commands). Each one only ever
sends something to the account's **own** sign-in email, lifts a pause the person could wait out, or
reads state — so it's safe even if the sender isn't who they say. The agent runs them only when the
From address matches the account's sign-in email (AGENT.md "Verify the sender").

| Problem | Action | Then tell them |
|---|---|---|
| Sign-in paused ("Too many sign-in attempts") | `clear-lockout` | They can sign in now; if unsure of the password, use "Forgot Password?". |
| Forgot password / reset email never came / link expired | `send-password-reset` | We sent a fresh reset email to the address they sign in with (code + link, 1 hour). |
| Verification code never came / expired | `resend-verification` | We sent a new code (30 minutes); enter it on "Check your email". |
| "I paid for a pass but it didn't apply" | `check-purchases` | If there's an unused pass: open the purchase screen in the iPhone app and tap "Use" (or we can send a link, below). If none, escalate. |

**Changes confirmed by link.** For these the agent only sends a confirmation link to the account's own
sign-in email; nothing changes until the owner opens it and taps the button on the page (opening it
alone changes nothing). The link works once, for 24 hours, and a new request replaces the old link.
Tell them to check spam if it doesn't arrive, and never say the change is done.

| Request | Action | Then tell them |
|---|---|---|
| "Please delete my account" | `request-account-deletion` | Open the link we emailed and tap "Delete my account". (A commissioner of a league with other members must hand it over first.) |
| "Change my email to …" (still has the old inbox) | `request-email-change` | Open the link we emailed to your current address, tap "Email me the code", then enter the code we send to the new address. |
| A commissioner: "make <member> commissioner" | `request-commissioner-handover` | Open the link we emailed and tap "Make <name> commissioner". |
| "Use my unused pass on <league>" | `request-apply-pass` | Open the link we emailed and tap "Use the pass". |

Everything else that changes an account, league, picks, payments or the commissioner role stays with
the person in the app, their commissioner, or Clayton.

## 17. Help screenshots

Marked-up pictures of the app (the place to tap circled in red, numbered when there are steps, with
the steps written under the picture). Put one in a reply with `<p>[[shot:name]]</p>` right after the
step it shows; see AGENT.md "Auto-reply" for the rules. They show the demo league on an iPhone, so
names and amounts aren't the customer's. Each lives at `https://golfmajorspool.com/help/<name>.png`
and is made by `scripts/help-shots.mjs`.

**Members** (also fine for commissioners, except where noted)

| Name | Shows | Use for |
|---|---|---|
| `make-picks` | 1 My Entry tab, 2 Make Picks / Edit Picks | "How do I make / change my picks?" |
| `standings-tabs` *(out of date)* | the tournament tabs on Standings | "How do I see another tournament's results?" |
| `reports-menu` | 1 Reports, 2 Season Standings in its menu | season standings, Hall of Champions, pick history, past results |
| `account-button` | the person icon, top right | first step for anything in the member's menu (not for commissioners: they use the Commish tab) |
| `account-menu` *(out of date: no not-affiliated line under the links)* | the menu: 1 Leagues, 2 Settings | switching/joining leagues; display name, password, delete account |
| `member-venmo` | Venmo in that menu | "How do I add/change my Venmo?" (only in leagues that use Venmo) |
| `switch-league` *(out of date: the Leagues panel was made compact)* | Leagues panel, "Your leagues" list | "How do I switch to my other league?" |
| `join-league` *(out of date: "Join a league" is now a tile)* | Leagues panel, "Join a league" | "Where do I enter the code?" |

Members reach the Leagues panel from the person icon → Leagues; commissioners also from the "Leagues"
button on the Commish tab's "Viewing league" card (the Invite & Leagues tool is gone). Pair `account-button` with `account-menu`, `member-venmo`, `switch-league` or `join-league`
for a member who can't find the menu.

**Commissioners only**

| Name | Shows | Use for |
|---|---|---|
| `commish-tab` | the Commish tab | "Where are the commissioner tools?" |
| `commish-invite` *(out of date: the Invite & Leagues tool was removed; it's the "Leagues" button on the "Viewing league" card now)* | Invite & Leagues | league code and invite link, switching leagues |
| `commish-entry-fees` | Entry Fees & Venmo *(out of date)* | setting fees, turning Venmo on/off, changing who gets paid |
| `commish-fee-tracker` | Entry Fee Tracker | marking who has paid |
| `commish-payouts` | Payouts | how the pot is split (and the season pass payback) |
| `commish-pay-winners` | Pay Winners | paying winners once results are final |
| `commish-members` | Member Management | removing a member, making someone else commissioner |
| `commish-message` | Message Your Pool | texting the league |
| `commish-tournaments` | Tournaments This Season | skipping a tournament, or playing it after all |
| `commish-season-pool` | Season Pool | setting up the season-long prize |

