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

Not full prod: no server-side MP4 mux, no real Docker/nginx stack. The Library, templates, and exports live in browser IndexedDB in this mode (no `/api/library`), and Settings → Ahoy server shows Browser only (the Output folder group is hidden).

**Local Node server (optional)** — exercises `server/` APIs (Library, templates, exports, settings, output folder) without Docker:

```bash
cd ~/projects/ahoy-bump-maker/server
npm install --no-package-lock   # once; express + multer
mkdir -p /tmp/ahoy-output
PUBLIC_DIR=../web DATA_DIR=./data OUTPUT_DIR=/tmp/ahoy-output PORT=1236 node server.js
# open http://localhost:1236 — data under server/data (gitignored); output folder root is /tmp/ahoy-output
```

MP4 mux still needs `ffmpeg` on PATH; everything else matches the container. Omit `OUTPUT_DIR` (or point it at a missing folder) to see the "isn't available" state. `OUTPUT_DIR` can be any absolute folder (e.g. `C:\Plex\Ahoy` on Windows); the Settings path must resolve inside it, compared case-insensitively on Windows. Unset, it defaults to `/output` (`C:\output` on Windows).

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

`/data` (`DATA_DIR`) holds server-side user data (Library, templates, exports, settings; layout below). Existing stacks need the `volumes:` block added in Dockhand, or it is lost on recreate.

`/output` (`OUTPUT_DIR`) is optional. Both compose files carry a commented `# - /path/on/host/ahoy-output:/output` line; uncomment it with a real host path to enable **Settings → Ahoy server → Output folder**. It is left commented because Docker would otherwise create an empty host folder at the placeholder path. The image does not create `/output`, so "is it a directory" doubles as "is it mounted". The container runs as root, so files written there are root-owned on the host.

Do not add nginx `entrypoint`/`command` overrides — the image uses Node (`CMD ["node", "server.js"]`).

## Recommended dev setup (avoid Windows quirks)

**Use WSL for all git and terminal work.** Keep the repo in the WSL home directory so files stay UTF-8 and bash/git behave like Linux.

| Task | Where |
|------|-------|
| Edit code in Cursor | WSL path `\\wsl$\Ubuntu\home\<you>\projects\ahoy-bump-maker` |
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
server/        Node + Express + ffmpeg: static files, /api/mux-mp4, /api/library, /api/templates, /api/exports, /api/settings
Dockerfile     Production image
docker-compose.yml      Prod stack
docker-compose.dev.yml  Dev stack
assets/        README demo GIF/MP4 (not in Docker image)
```

## Export paths

- **Docker:** Browser records WebM → `POST /api/mux-mp4` → server ffmpeg → MP4 download. Works in Firefox.
- **Local python server:** May fall back to browser WASM ffmpeg (unreliable in Firefox). README tells users to prefer Docker for export.

Health check: `GET /api/health` → `{"ok":true,"mux":"ffmpeg"}`

## Server data layout (`DATA_DIR`)

```
library/index.json            [{ id, kind, name, ext, mime, size, createdAt }]
library/files/<id>.<ext>      kind = image | video | audio | font
templates/<id>.json           full template record (see below)
exports/index.json            [{ id, title, year, size, createdAt, outputPath }]
exports/files/<id>.mp4
settings.json                 { outputEnabled, outputFolder, brand, setupDone }   (no outputEnabled = legacy: on iff outputFolder)
tmp/                          multer upload staging (cleared on start)
```

On startup a legacy `fonts/index.json` (font upload, before the Library) is moved into the Library with the **same ids**, so existing `"ahoy-font-<id>"` stacks keep working; the old index is renamed `index.json.migrated`.

## Library API

- `GET /api/library?kind=image,video` → `{ assets: [{ id, kind, name, ext, mime, size, createdAt, url }] }` (kind filter optional)
- `POST /api/library` (multipart `files`, up to 100) → `201 { assets, errors: [{ name, error }] }`. Kind: font magic bytes first (TTF/OTF/WOFF/WOFF2, 10 MB cap), then extension, then MIME. 1 GB per file.
- `GET /api/library/:id/file` → bytes with Range support, `nosniff`, sandbox CSP, immutable cache
- `PATCH /api/library/:id` `{ name }` → `{ asset }`
- `DELETE /api/library/:id`

## Templates API

- `GET /api/templates` → `{ templates: [{ id, name, savedAt, cardCount, hasAudio, hasBackground }] }`
- `GET /api/templates/:id` → `{ template }`
- `POST /api/templates` (JSON, 5 MB) → `201 { template }`; `409` if the name exists (case-insensitive)
- `PUT /api/templates/:id` (replace), `PATCH /api/templates/:id` `{ name }`, `DELETE /api/templates/:id`

Template record (v2): `{ kind: 'ahoy-template', version: 2, name, cards, settings, audio, background, ... }`, with media as Library refs (`image: { assetId, name, scale, pos }`, `audio: { assetId, name, ext }`, `background: { assetId, type, name }`). Export/import file (`*.ahoy.json`): `{ kind: 'ahoy-template-bundle', version: 2, template, assets: [{ id, kind, name, ext, mime, size, data: base64 }] }`, covering card images, audio, background, and any `ahoy-font-<id>` in font stacks. On import, assets already in the Library (same id and size) are reused; the rest are uploaded and ids/font stacks remapped. v1 template files (inline `dataUrl` media) still import: their media is moved into the Library.

## Exports + settings API

- `POST /api/exports` (multipart `video`, `title`, `year`) → `201 { export, outputError }`. If the output folder is active (switch on, path saved, `/output` mounted), the MP4 is also copied to `<folder>/<Title> (<Year>)/<Title> (<Year>).mp4`. It never overwrites: if that folder already exists it uses `<Title> 2 (<Year>)`, `<Title> 3 (<Year>)`, … (counter before the year so Plex still parses `Name (Year)`), and the export's `fileName` uses the chosen name. When the copy succeeds the editor skips the browser download and shows a toast linking to Library → Exports; if there is no output folder or the copy fails, it downloads as before. The title is sanitized (`:` → ` - `, slashes → space, `<>"|?*` dropped); the editor always sends the current year (there is no Year field; a stored `exportYear` in old drafts/templates is ignored), and the server falls back to its own current year if it's missing.
- `GET /api/exports` → `{ exports: [{ id, title, year, fileName, size, createdAt, outputPath, destination, outputError, url }] }`. `destination` is `'folder'` (written to `outputPath`, not downloaded) or `'browser'` (downloaded; `outputError` says why the folder write failed, if it was attempted). Entries from before this field: `outputPath` set means the folder, otherwise the browser.
- `GET /api/exports/:id/file[?download]`, `DELETE /api/exports/:id` (output-folder copy is kept)
- `GET /api/settings` → `{ settings: { outputEnabled, outputFolder, outputRoot, outputRootAvailable, outputActive, brand, setupDone } }`. `outputActive` = enabled and a folder is saved and `OUTPUT_DIR` is mounted; exports only go to the folder when it's true (On without a path still downloads).
- `PUT /api/settings` `{ outputEnabled?, outputFolder?, brand?, setupDone? }` (writes are serialized): `brand` replaces the saved brand after `cleanBrand` (see Brand below); `setupDone` marks the first-run setup as finished or skipped. A non-empty `outputFolder` must pass the folder check below (empty clears the path). Turning `outputEnabled` on with a saved path re-runs the check. Relative values resolve against `OUTPUT_DIR`.
- `POST /api/settings/test-output` `{ outputFolder }` → `200 { ok, folder, message }` or `400 { ok: false, error }`. The check: non-empty; resolves inside `OUTPUT_DIR` ("Path must be inside /output"); `OUTPUT_DIR` exists ("/output isn't available. With Docker, map a host folder to it in your compose file…; running the server directly, create the folder or set OUTPUT_DIR…"); the folder exists or can be created; a temp file `.ahoy-write-test-<uuid>` can be written and deleted ("Not writable: …"). Test removes any folders it created; Save keeps them.

### Brand

Shape (`web/brand.js` `normalizeBrand`, server `cleanBrand`): `{ serverName, collectionTitle, signOffName, fontFamily, logo: { assetId, name } | null, palette: ['#rrggbb', …≤8], colors: { background, text, accent }, colorsCustom, updatedAt }`. Text fields are trimmed, stripped of control characters, and clipped (80/120/80/300 chars); colors must be `#rrggbb` (else defaults `#000000` / `#ffffff` / `#ffffff`); `logo.assetId` must be a Library id. `collectionTitle` is a template where `{server}` becomes the server name (default `Welcome to {server}`). Brands saved before `signOffName` had `ownerName`, `signOff` and `signOffTag`: both `normalizeBrand` and `cleanBrand` (also on `GET /api/settings`, keeping `updatedAt`) set `signOffName` to the tag, else the owner name, and drop the old fields. In browser-only mode the same `{ brand, setupDone }` lives in `localStorage['ahoy-app-settings-v1']`.

The palette is extracted in the browser (`extractPalette`: median cut on a 72 px downscale, transparent pixels ignored); `rolesFromPalette` picks background = darkest (darkened to luminance ≤ 0.05), text = lightest with contrast ≥ 7:1 (else white), accent = most saturated other color with contrast ≥ 3:1. Swatches and the three color inputs override; `colorsCustom` tracks overrides and **Reset to logo colors** reruns the roles. `accent` and `collectionTitle` are stored for posters/collection work and not used in bumps yet.

Bump colors are draft/template settings `textColor` / `bgColor`; drafts and templates without them load as `#ffffff` on `#000000`, so they look unchanged. The brand (font + background + text color) is applied only when there is no draft yet, on **Clear all**, via **Apply brand** (Text style tab), or from the "Apply to this bump" toast after setup. **Load example** puts `signOffName` on its last card (`DEFAULT_SIGN_OFF_NAME`, "Captain Petra", when blank) and the brand logo when set. Changing the Text style font or size re-renders the preview and every collapsed card's text right away (`syncCardTextStyles`); cards with a font or size override keep it.

### Storage mode card

**Settings → Ahoy server** (`#storageSection`, first in Settings and step 1 of setup) shows the mode from `storage.detectBackend()` (server when `GET /api/library` returns JSON); there is no switch. `renderStorageMode()` in `app.js` sets the status line, marks the current mode card, hides the "Set it up with Docker / Node server" links when the server is up, and shows the **Output folder** subsection (`#outputSection.settingsSubsection`, ids unchanged) only in server mode. Its links point at README anchors `#ways-to-run-ahoy`, `#docker` and `#node-server`; keep those headings stable.

First-run setup (`web/brand-ui.js`) opens when `setupDone` is false and no brand is saved. Steps: storage mode (`#storageBody`), then `#brandGroupIdentity`, `#brandGroupLook`, `#brandGroupType`. It moves those real Settings nodes into the dialog and puts them back on close, so there is one form. Finish saves the brand and sets `setupDone`; Skip only sets `setupDone`. **Settings → Run setup** reopens it.

The editor picks the server backend when `GET /api/library` returns JSON; otherwise `web/storage.js` uses IndexedDB with the same shapes (templates keyed by name, exports kept as blobs). Fonts are referenced as the CSS stack `"ahoy-font-<id>", Helvetica Neue, Arial, sans-serif`, so a missing font falls back to the default look and shows as "Missing uploaded font". Older drafts with a typed custom stack show as "Saved: <family>".

## Editor implementation notes

- **Draft persistence:** IndexedDB (`ahoy-draft-db` v4, stores `draft`, `templates`, `library`, `exports`; the v3 `fonts` store is folded into `library` on upgrade), with localStorage fallback. Draft v2 stores Library refs (`assetId`). v1 drafts with inline `dataUrl` media still load; that media is uploaded into the Library in the background and the draft is rewritten. Media that could not be added to the Library (upload failed) is kept inline up to **32 MB** with a status warning; bundled app assets (the example dog) are saved by URL (`src`).
- **Upload flow:** every upload button opens the source menu (`web/library-ui.js`): computer uploads go to the Library first, then attach by asset; if the upload fails the file is used from an object URL for the session. On first load in server mode, templates found in the browser's IndexedDB are offered for a one-time import (`localStorage['ahoy-browser-templates-migration']`); Library → Templates keeps an import button until it succeeds.
- **Views:** Bumps / Library / Collection / Settings tabs, routed by hash (`#/library`, `#/settings`, …). The topbar editor actions only show on Bumps.
- **Branding:** production assets are `web/assets/ahoy-logo.svg` (pure `[ahoy]` wordmark) and `web/assets/ahoy-mark.svg` (`[a]` favicon). Logo experiments (megaphone, ship mockups) stay gitignored under `web/assets/`.
- **Help rule (all new UI):** every section gets **one** inclusive `<p class="sectionSummary">` under its title saying what it's for; particulars go in tooltips, never in a second or extra summary/hint paragraph (live status lines, previews and empty states are fine). Every control gets a `data-help="…"` sentence saying what it does, what it affects, and how to use it. `web/help.js` (`initHelp`) shows one shared tooltip (`#helpTip`, `role="tooltip"`) on hover (350 ms), keyboard focus, or touch press-and-hold (450 ms; the tap that follows is swallowed), and mirrors the text into `aria-description`. Use `setHelp(el, text)` for controls created or changed in JS. A visually hidden switch input inherits help from its `<label>`. Don't use `title=` for help.
- **Files:** `web/help.js` (tooltips), `web/brand.js` (brand shape, palette extraction, color roles), `web/brand-ui.js` (Settings → Brand and the setup wizard).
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
