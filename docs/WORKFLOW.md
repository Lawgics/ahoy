# [ahoy] development workflow

Steering doc for humans and AI assistants. Read this when starting fresh or before Docker/CI work.

**Audience:** development, deployment, and troubleshooting — not end users. User-facing docs live in [`README.md`](../README.md) at the repo root.

## Environments

| Environment | Branch | Image tag | Dockhand stack | URL |
|-------------|--------|-----------|----------------|-----|
| **Local** | any (uncommitted OK) | — | — | `http://localhost:1234` |
| **Dev container** | `dev` | `:dev` | `ahoy-dev` | `http://<server>:1235` |
| **Prod container** | `main` | `:latest` | `ahoy` | `http://<server>:1234` |

## When to use which

**Local (`python3 -m http.server` in WSL)** — fast UI/editor work:

```bash
cd ~/projects/ahoy-bump-maker/web
python3 -m http.server 1234
```

Good for: cards, text, drag, draft save, styling, preview layout.

Not full prod: no server-side MP4 mux, no real Docker/nginx stack. Uploaded fonts are stored in browser IndexedDB in this mode (no `/api/fonts`).

**Local Node server (optional)** — exercises `server/` APIs (e.g. font storage) without Docker:

```bash
cd ~/projects/ahoy-bump-maker/server
npm install --no-package-lock   # once; express + multer
PUBLIC_DIR=../web DATA_DIR=./data PORT=1236 node server.js
# open http://localhost:1236 — fonts saved under server/data/fonts (gitignored)
```

MP4 mux still needs `ffmpeg` on PATH; everything else matches the container.

**Dev container** — full stack without touching prod:

- Dockerfile / `server/` / export pipeline changes
- Firefox export (needs `/api/mux-mp4`)
- Anything that only breaks in Linux/Docker

**Prod container** — stable install; update only after dev verification.

## Git branch flow

```
dev  ──(test on :1235)──► merge ──► main ──(auto :latest)──► prod :1234
```

1. `git checkout dev`
2. Make changes, test locally in `web/`
3. Commit, `git push origin dev`
4. Wait for GitHub Actions (builds `ghcr.io/lawgics/ahoy-bump-maker:dev`)
5. Dockhand: pull + recreate **ahoy-dev**
6. Smoke test: `/api/health`, Load example, Preview, Export (Firefox)
7. `git checkout main` → `git merge dev` → `git push origin main`
8. Dockhand: pull + recreate **ahoy** (prod)

## Dockhand compose files

- **Prod:** `docker-compose.yml` → port **1234**, image **:latest**, volume **ahoy-data** → `/data`
- **Dev:** `docker-compose.dev.yml` → port **1235**, image **:dev**, volume **ahoy-dev-data** → `/data`

`/data` (`DATA_DIR`) holds server-side user data (currently uploaded fonts in `/data/fonts`). Existing stacks need the `volumes:` block added in Dockhand, or uploads are lost on recreate.

Do not add nginx `entrypoint`/`command` overrides — the image uses Node (`CMD ["node", "server.js"]`).

## Recommended dev setup (avoid Windows quirks)

**Use WSL for all git and terminal work.** Keep the repo in the WSL home directory so files stay UTF-8 and bash/git behave like Linux.

| Task | Where |
|------|-------|
| Edit code in Cursor | WSL path `\\wsl$\Ubuntu\home\mars\projects\ahoy-bump-maker` |
| `git add/commit/push` | **WSL** (`~/projects/ahoy-bump-maker`) |
| Local UI test | **WSL:** `python3 -m http.server 1234` in `web/` |
| Docker image build | **GitHub Actions** (not local — no Docker on Windows) |
| Container test | **Dockhand** pulls `:dev` or `:latest` from GHCR |
| Homelab logs/debug | **SSH** (optional; only when something fails in container) |

**WSL quick start:**

```bash
cd ~/projects/ahoy-bump-maker
git status
cd web && python3 -m http.server 1234
# open http://localhost:1234
```

**Why not PowerShell for git?** Some Windows tools save `Dockerfile` and YAML as UTF-16, which breaks Docker and Actions. WSL + `.gitattributes` + `.editorconfig` prevents that at the source.

**Why not SSH for everything?** SSH to the homelab is great for `docker logs` and emergencies, but slow for day-to-day edits. GitHub Actions already builds images; Dockhand already pulls them — you only SSH when you need to poke the server.

**Automation flow (you test, AI ships):**

1. You: creative direction + local/container testing
2. AI: edits in repo, commits via WSL, pushes `dev`
3. Actions: builds `ghcr.io/lawgics/ahoy-bump-maker:dev`
4. You: Dockhand recreate **ahoy-dev** → smoke test on `:1235`
5. AI: merge `dev` → `main` when you say go → prod `:1234`

## Windows + UTF-16 (if something still breaks)

On Windows, some editors save `Dockerfile`, `.dockerignore`, and workflow YAML as **UTF-16**. GitHub Actions and Docker will fail (`unknown instruction: FROM`, YAML syntax error).

**Prevention (in repo):** `.gitattributes`, `.editorconfig`

**If a file is already UTF-16:**

- Re-save via WSL: `iconv -f UTF-16LE -t UTF-8 Dockerfile -o Dockerfile`
- Or GitHub web editor
- Or `scripts/fix-utf8-encoding.ps1`

**CI safety net:** Actions converts UTF-16 `Dockerfile` before build (backup only).

## Project layout

```
web/           Browser app (canvas editor, cards, export UI)
server/        Node + Express + ffmpeg: static files, /api/mux-mp4, /api/fonts
Dockerfile     Production image
docker-compose.yml      Prod stack
docker-compose.dev.yml  Dev stack
assets/        README demo GIF/MP4 (not in Docker image)
```

## Export paths

- **Docker:** Browser records WebM → `POST /api/mux-mp4` → server ffmpeg → MP4 download. Works in Firefox.
- **Local python server:** May fall back to browser WASM ffmpeg (unreliable in Firefox). README tells users to prefer Docker for export.

Health check: `GET /api/health` → `{"ok":true,"mux":"ffmpeg"}`

## Font API

- `GET /api/fonts` → `{ fonts: [{ id, name, format, size, createdAt, url }] }`
- `POST /api/fonts` (multipart `font`, optional `name`) → `201 { font }`; TTF/OTF/WOFF/WOFF2 sniffed by magic bytes, 10 MB cap
- `GET /api/fonts/:id/file` → font bytes (immutable cache)
- `DELETE /api/fonts/:id`

Stored as `DATA_DIR/fonts/<id>.<ext>` + `index.json`. The editor uses this API when `GET /api/fonts` returns JSON, otherwise falls back to an IndexedDB `fonts` store (DB version 3). Uploaded fonts are referenced in drafts/templates as the CSS stack `"ahoy-font-<id>", Helvetica Neue, Arial, sans-serif`, so a missing font falls back to the default look and shows as "Missing uploaded font". Older drafts with a typed custom stack show as "Saved: <family>" in the menu.

## Editor implementation notes

- **Draft persistence:** IndexedDB (`ahoy-draft-db`, stores `draft`, `templates`, `fonts`), with localStorage migration fallback. Audio/background blobs capped at **32 MB** each for draft storage; user sees a status message if exceeded.
- **Branding:** production assets are `web/assets/ahoy-logo.svg` (pure `[ahoy]` wordmark) and `web/assets/ahoy-mark.svg` (`[a]` favicon). Logo experiments (megaphone, ship mockups) stay gitignored under `web/assets/`.
- **README policy:** document user-visible behavior only. Dev branches, CI tags, WSL setup, and contributor pointers belong here (or `AGENTS.md`), not in README.

## Commits

- User prefers to control git commits unless explicitly asked to commit.
- Batch related changes; test locally first when possible.
- Push `dev` for container testing; merge to `main` for prod.

## First-time dev branch setup

```bash
git checkout main
git pull origin main
git checkout -b dev
git push -u origin dev
```

Create **ahoy-dev** stack in Dockhand from `docker-compose.dev.yml`.

## Smoke test checklist (dev or prod)

- [ ] App loads at `/`
- [ ] `/api/health` returns OK
- [ ] Load example → Preview → Export in Firefox
- [ ] Draft restores after refresh (if testing editor changes)
