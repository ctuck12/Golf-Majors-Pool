# Support guide sync: run instructions

A scheduled task runs you once a day. Your job is to keep each app's support guide matching the
app as it is on `main` right now, so the support agent (`AGENT.md`) answers from how things work today.
You only write documentation. You never change app code.

| App | Repository | Guide |
|---|---|---|
| Golf Majors Pool | ctuck12/golf-majors-pool | `docs/support/SUPPORT_GUIDE.md` (+ `AGENT.md` for the support API) |
| RoundLink | ctuck12/roundlink | `docs/support/SUPPORT_GUIDE.md` |

## Each run

1. **Get both repositories** on their latest `main`, able to push (attach each with push access if
   it isn't already, clone it if it isn't checked out, then `git pull`).
2. **What changed.** Each guide's first lines hold
   `<!-- guide-synced-through: <commit> <date> -->`. Run `git log --reverse --format='%h %s' <commit>..HEAD`
   in that repo. Nothing listed → that guide is current; move on.
3. **Sort each commit** by reading its message and `git show --stat`:
   - **Customers see it**: screens, button or tab names, steps, what a setting does, error messages,
     emails and notifications, limits, prices, dates and deadlines, who can do what (members vs
     commissioners / admins), sign-in and account behavior, payments and payouts.
   - **Support tooling** (Golf Majors Pool `app/api/admin/support/**`, `app/lib/support-*.ts`): what
     the lookup returns, which actions exist.
   - **Neither** (refactors, tests, CI, styling that changes no words or steps, data fixes): skip.
4. **Read the diffs** of everything customers see (`git show <commit>`), and read the current code
   around it, so you document how it works now, not just what the diff touched. A later commit can
   undo or change an earlier one: the code at `HEAD` is what counts.
5. **Update the guide** in its own style (short, plain words, the app's real button names in quotes):
   - change the steps, names, numbers and rules that changed; add new features to the right section
     with where they are and who can use them; remove what's gone;
   - add new error messages to the error table with what they mean, and fix changed ones;
   - document only what the code shows. Unsure what something does → leave it out and list it in
     your summary.
6. **Support tooling (Golf Majors Pool).** Keep `AGENT.md`'s "Lookup" field list matching what the
   lookup returns. Do **not** add new actions to `AGENT.md`'s actions list or change what the agent is
   allowed to do: list new or changed actions in your summary for Clayton to approve.
7. **Help screenshots (Golf Majors Pool).** For each row of the guide's "Help screenshots" table,
   check whether a commit since the sync changed what that picture shows (its button or row names,
   their order or place, the steps). If so, add *(out of date)* after the name in its row, so the agent
   stops using it, and list it in your summary ("re-run `scripts/help-shots.mjs`"). When Clayton
   regenerates them he removes the mark.
8. **Weekly full check (Sundays).** Also check every button, tab, screen name and error message the
   guide quotes against the code (`grep` each one). Fix any that no longer exist or read differently.
9. **Mark it synced.** Set the guide's first-line marker to `HEAD`'s short hash and today's date,
   even when only skipped commits came in.
10. **Commit and push** to `main`:
    - stage only files under `docs/support/` and check `git diff --cached --name-only` lists nothing else;
    - message `Support guide sync: <one line of what changed>`;
    - `git pull --rebase origin main`, then `git push origin main` (retry a network error up to 3 times).
    If anything other than `docs/support/` would be committed, or the push is refused, stop and say so.

## Summary

End with a short summary, per app: what changed in the guide (one line each), screenshots marked
out of date, new or changed support actions waiting for approval, and anything you couldn't work
out. If neither guide needed anything beyond the marker, your entire final message must be exactly:
Support guides already current.

## Hard rules

- Only `docs/support/` files, only on `main`, only documentation. Never app code, tests or config.
- Never weaken a safety rule in `AGENT.md` (sender checks, escalation, what never auto-sends).
- Never copy secrets, customer data or anything from a `.env` file into the guide.
