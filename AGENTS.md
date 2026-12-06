# AI / agent notes

Start here, then read **`docs/WORKFLOW.md`** for full development and deployment workflow.

## Quick reference

- **Repo:** `Lawgics/ahoy` — Ahoy, a Plex announcement bump maker (Adult Swim style). The product name is "Ahoy"; the "!" appears only in the logo.
- **Prod image:** `ghcr.io/lawgics/ahoy:latest` (branch `main`)
- **Dev image:** `ghcr.io/lawgics/ahoy:dev` (branch `dev`)
- **Local dev:** `web/` + `py -m http.server 1234`
- **Cursor rule:** `.cursor/rules/ahoy-workflow.mdc`

## Terminal / git

- **Use WSL** for `git` and shell commands (`~/projects/ahoy-bump-maker`)
- Do **not** rely on PowerShell for Dockerfile or YAML edits (UTF-16 risk)
- Docker builds happen in GitHub Actions; homelab testing via Dockhand `:dev` / `:latest`
- SSH to homelab only for container logs/debug, not routine deploys

## User preferences

- Commits only when requested
- User does creative direction + testing; AI handles implementation and git pushes
- Homelab deploy via Dockhand + docker compose
- No Docker on Windows dev PC — container testing uses `dev` branch + second stack
