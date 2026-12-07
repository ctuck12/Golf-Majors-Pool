# App Store Connect: privacy answers and URLs

Matches `public/privacy.html`. When the app starts collecting something new, update both.

## URLs (App Store Connect → App Information / version page)

- **Privacy Policy URL:** https://golfmajorspool.com/privacy.html
- **Support URL:** https://golfmajorspool.com/support.html
- **Marketing URL (optional):** https://golfmajorspool.com

## App Privacy questionnaire (App Store Connect → App Privacy → Get Started)

**"Do you or your third-party partners collect data from this app?"** → **Yes**

For every data type below, answer the follow-up questions the same way unless noted:
- **Used for:** App Functionality (only)
- **Linked to the user's identity:** Yes
- **Used for tracking:** No

| Category | Data type to tick | Why |
|---|---|---|
| Contact Info | **Name** | First and last name on the standings |
| Contact Info | **Email Address** | Sign-in, verification code, password reset |
| Contact Info | **Phone Number** | Optional (sign-up or Leagues → Your account); commissioners text the league |
| Contact Info | **Other User Contact Info** | Venmo username (leagues that use Venmo) |
| User Content | **Customer Support** | Support reference and Contact us records |
| User Content | **Other User Content** | Picks, tie-breaks, entry-fee status, commissioner announcements |
| Identifiers | **User ID** | Account ID (also sent to RevenueCat for purchases) |
| Purchases | **Purchase History** | Season passes, which league/season they were used on |
| Usage Data | **Product Interaction** | Which members opened a notification/announcement, tips seen, which screen Contact us was tapped on |
| Diagnostics | **Other Diagnostic Data** | App version and device type saved with Contact us taps |
| Identifiers | **Device ID** | Capgo's anonymous update ID. For this one answer **Linked: No** |

**Leave unticked:** Location, Health & Fitness, Financial Info (payment details never reach us;
Apple handles them), Sensitive Info, Contacts (the app never reads or uploads the address book;
the one number a commissioner picks is covered by Phone Number), Browsing History, Search History,
Photos or Videos, Audio, Crash Data, Performance Data, Advertising Data.

**Tracking:** No. There are no ads, no third-party analytics and no data shared with data brokers.

## Other first-submission items

- **App Review Information → Sign-in required:** Yes. Give a demo account (email + password)
  that's in a league with sample picks, so the reviewer can see standings, picks and the
  Commissioner Hub.
- **In-App Purchases:** submit the season pass products together with this first version,
  each with a review screenshot of the paywall.
- **Terms of Use:** optional (no auto-renewing subscriptions). Adding
  "Terms of Use: https://golfmajorspool.com/terms.html" at the end of the description is fine.
- **Review notes (App Review Information → Notes):** say plainly that the app never takes, holds
  or pays out money: entry fees are optional and paid between friends outside the app (Venmo
  just opens with an amount filled in), and the only purchase is a league season pass through
  In-App Purchase. Reviewers look closely at anything that resembles real-money contests
  (guideline 5.3), so this heads off questions.
- **Age rating:** answer the questionnaire honestly; there is no gambling or contest with prizes
  inside the app.
