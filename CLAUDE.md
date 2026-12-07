@AGENTS.md

# Deployment — do NOT use the Vercel MCP tools

This project deploys automatically through Vercel's Git integration: pushing to
`main` triggers a production build, and pushing any branch triggers a preview
build. You do NOT need the Vercel MCP tools (`deploy_to_vercel`,
`list_deployments`, `get_deployment`, `list_projects`, `list_teams`, etc.) to
deploy — they only read status, and calling them forces the user to approve a
permission popup every session (the MCP server ID rotates, so saved allow-rules
never match). To deploy: commit, push to the target branch, and tell the user it
will deploy via Git integration. Only call a Vercel MCP tool if the user
explicitly asks you to check/verify deployment status.

# Support guide — keep it current

The support agent answers customer email from `docs/support/SUPPORT_GUIDE.md` and the code on
`main`. Any change customers can see (screens, button names, steps, error messages, limits, prices,
dates, emails, who can do what) updates the guide in the same branch. If it changes a screen shown in
the guide's "Help screenshots" table, re-run `scripts/help-shots.mjs` or mark that row *(out of date)*.
Support API changes (`app/api/admin/support/**`, `app/lib/support-*.ts`) also update `docs/support/AGENT.md`.
