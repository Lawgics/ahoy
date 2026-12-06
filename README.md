<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/assets/ahoy-logo.svg">
    <img src="web/assets/ahoy-logo-light.svg" alt="Ahoy!" width="300">
  </picture>
</p>

# Ahoy

**Short Adult Swim–style videos for your Plex users — announcements, how-tos, and more.**

## Why this exists

Self-hosted Plex admins often struggle to reach everyone on the server:

- **Group texts** expose phone numbers and are easy to mute
- **Discord** only works if every viewer actually uses it
- **Email** gets ignored or lost

Your users already open Plex to watch something. **Ahoy** lets you meet them there — create simple Adult Swim–style bump videos for whatever you need to say: maintenance windows, library updates, new features, or a quick how-to (e.g. screenshots + short text walking someone through Watchlisting so they can request titles from you). Export an MP4 and deliver it on Plex as a **pre-roll** or a pinned **home screen** collection.

## See it in action

### Example output

![Example output](assets/example-output.gif)

### Demo

_App walkthrough (screen recording) coming soon._

## What you can do

Ahoy is a small browser app — no video editor to learn. You build a short bump slide-by-slide, preview it, and download an MP4 for Plex.

- **Set up your brand once** — The first time you open Ahoy, a short setup shows where your work is kept (**Ahoy server** or **Browser only**) and walks you through your **Brand** (server name, logo, colors, font, sign-off). Skip it if you like and reopen it any time from **Settings → Run setup**.
- **Create a multi-part bump** — Add cards (like slides). Each card shows for a few seconds, one after another — perfect for "hey everyone" → the news → a sign-off, or step-by-step how-tos.
- **Use text, images, or both** — Type your message, add a logo, screenshot, or photo, or combine them on the same card (e.g. a UI screenshot + a one-line tip).
- **Teach a quick workflow** — Drop screenshots onto cards and walk users through a process in the same format as an announcement — no full video editor required.
- **Control timing** — Set how long each card stays on screen. Not sure? Click the **Suggested** time under Seconds and it picks a readable length based on the card's word and character count.
- **Style text per card** — Set a default font under **Text style**, then override font or size on individual cards (e.g. a quiet sign-off on the last card).
- **Keep everything in a Library** — The **Library** tab holds your images and logos, audio, background images/videos, and fonts, plus saved templates and past exports. Browse, filter, rename, delete, or drag in a batch of files at once. Every upload button in the editor offers **Upload from computer** or **Choose from library**, and anything you upload from your computer lands in the Library automatically. In Docker it's all saved on the server; when running from source with a plain static server it's saved in your browser.
- **Brand colors and font** — In **Settings → Brand**, add your logo or mascot (from your computer or the Library) and Ahoy picks a background, text, and accent color from it. Click a swatch or a color box to change any of them, or **Reset to logo colors**. Pick a default font (including your own), and set your server name (e.g. `The Pirate Ship`), collection title (default `Welcome to {server}`), and sign-off name (e.g. `Captain Petra`, the default; used on the last card of the example and on posters later). New bumps start with your brand colors and font; existing drafts are left alone, and **Apply brand** under **Text style** restyles the open bump. Brand colors only affect your videos and posters, not the app itself.
- **Help everywhere** — Every section has a one-line summary under its title, and every button and field explains what it does: hover over it, tab to it, or press and hold it on a touchscreen.
- **Use your own fonts** — **Add font** (TTF, OTF, WOFF, WOFF2) under **Text style**. Fonts show up under **Your fonts** in every font menu, previewed in their own typeface, and render in the preview and exported MP4.
- **Position everything visually** — Click a card, then drag text and images in the preview until the layout looks right. No coordinate math.
- **Add atmosphere (optional)** — Background image or video (with mute/loop controls), light grain, quick fades, background music — or skip all of it and keep the classic black bump look.
- **Choose output size and name** — **Output** sets the export **Title** (files are named `Title (Year).mp4` using the current year), resolution, and FPS; font size scales automatically when you change resolution.
- **Preview the full video** — Hit **Preview** to watch the whole bump; a progress bar shows how far you are.
- **Export an MP4** — One click downloads a file you can drop into Plex pre-rolls, NeXroll, or a media folder. Each export is also kept under **Library → Exports** to re-download later. After export you can play the result in the app, then go back to editing.
- **Save exports to a folder** — With the [Ahoy server](#ways-to-run-ahoy) in **Ahoy server** mode, enter a folder the server can write to under **Settings → Storage Mode → Output folder** and click **Save** (it's tested first; **Test** checks without saving). Exports are then saved to `<folder>/<Title> (<Year>)/<Title> (<Year>).mp4` instead of downloading (grab a copy anytime from **Library → Exports**). Existing files are never overwritten: a second export with the same name becomes `<Title> 2 (<Year>)`, then `3`, and so on.
- **Pick up where you left off** — Your work saves automatically in the browser while you edit.
- **Save templates** — Use **Templates** in the top bar to save a reusable deck (greeting, logo, sign-off, music, and more) and load it for the next video. Manage them in **Library → Templates**; **Export** makes a single file that includes the template's images, audio, background, and fonts, and **Import template** brings it back on any install.
- **Preview media** — Play audio and check background files in the editor before you export.

## Ways to run Ahoy

Ahoy has two parts: the **editor**, which runs in your web browser, and the optional **Ahoy server**, which stores your Library, templates, and exports in one place for every browser and device, makes MP4s reliably, and can save exports straight into a folder (such as one Plex reads). Ahoy detects the server automatically. **Settings → Storage Mode** shows the current mode; when a server is running you can also choose **Browser only** there (each browser keeps its own work and exports download) if you don't want to set up the output folder.

There are three ways to run it:

| | [Docker](#docker) | [Node server](#node-server) | [Plain web server](#plain-web-server-browser-only) |
|---|---|---|---|
| **Mode** | Ahoy server | Ahoy server | Browser only |
| **You install** | Docker (Docker Desktop on Windows and Mac) | Node.js 20+ and ffmpeg | Python 3, or any static web server |
| **Library, templates, exports** | On the server (`ahoy-data` volume) | On the server (`server/data`, or `DATA_DIR`) | In that one browser |
| **Shared across browsers and devices** | Yes | Yes | No |
| **Output folder** | Yes (`/output` mount) | Yes (`OUTPUT_DIR`) | No, exports download |
| **MP4 export** | On the server; works in Firefox, Chrome, and Edge | On the server; works in Firefox, Chrome, and Edge | In the browser; slower and less reliable, especially in Firefox |
| **Updating** | `docker compose pull` | `git pull`, then `npm install` | `git pull` or a new ZIP |
| **Good for** | Homelabs and always-on servers | Your own PC, without Docker | Trying Ahoy out |

Drafts (the bump you're editing) are always kept in the browser you're editing in, in every mode.

### Docker

Works on Windows, Mac, and Linux.

1. **Install Docker.**
   - **Windows / Mac:** install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and start it.
   - **Linux:** install [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin.
   - Or use a Compose manager such as **Dockhand**, **Dockge**, or Portainer and paste the file below into it.
2. **Create a folder** (for example `ahoy`) and save this as `docker-compose.yml` in it:

   ```yaml
   services:
     ahoy:
       image: ghcr.io/lawgics/ahoy:latest
       container_name: ahoy
       ports:
         - "1234:80"
       volumes:
         - ahoy-data:/data
         # Optional output folder: your folder on the left, /output on the right
         # - /path/on/your/computer:/output
       restart: unless-stopped

   volumes:
     ahoy-data:
   ```

   The `ahoy-data` volume keeps your Library, templates, exports, and settings across updates.
3. **Optional: output folder.** Uncomment the `/output` line and put your folder on the left:

   | Your computer | Line in `docker-compose.yml` |
   |---------------|------------------------------|
   | Linux | `- /srv/plex/ahoy:/output` |
   | Mac | `- /Users/you/Movies/Ahoy:/output` |
   | Windows | `- C:/Plex/Ahoy:/output` |

   Create the folder first. In Ahoy, go to **Settings → Storage Mode → Output folder**, enter `/output` (or a folder inside it, such as `/output/bumps`) and click **Save**. Ahoy server mode needs this folder; if you skip it, choose **Browser only** instead. On Linux the container writes files as root, so check their owner if Plex can't read them.
4. **Start it** from that folder: `docker compose up -d`
5. **Open** **http://localhost:1234** (or `http://<server-ip>:1234` from another device).

**Updating:** `docker compose pull`, then `docker compose up -d`.

### Node server

Runs the same Ahoy server directly on your computer, without Docker.

1. **Get the code.** Either `git clone https://github.com/Lawgics/ahoy.git`, or on GitHub click **Code → Download ZIP** and unzip it (for example to `C:\ahoy` or `~/ahoy`).
2. **Install Node.js 20 or newer, and ffmpeg.**
   - **Windows** (PowerShell):

     ```powershell
     winget install OpenJS.NodeJS.LTS
     winget install Gyan.FFmpeg
     ```

     Then close PowerShell and open a new one so both are on your `PATH`.
   - **Mac** (with [Homebrew](https://brew.sh/)): `brew install node ffmpeg`
   - **Linux** (Ubuntu / Debian): `sudo apt install nodejs npm ffmpeg`. If `node -v` then shows a version below 20, install Node from [nodejs.org](https://nodejs.org/) instead.
   - **WSL:** install the Linux packages inside WSL. `which node` should print a Linux path such as `/usr/bin/node`, not one under `/mnt/c/`.

   Check both: `node -v` and `ffmpeg -version`.
3. **Install the server's packages.** In a terminal, go to the `server` folder inside the code and run `npm install`:

   ```bash
   cd ahoy/server
   npm install
   ```

4. **Choose your settings.** The server reads these environment variables:

   | Variable | What it does | Default |
   |----------|--------------|---------|
   | `PUBLIC_DIR` | Where the editor's files are. **Required:** set it to `../web` | `server/public` (only exists in the Docker image) |
   | `PORT` | Port to listen on. Use `1234` | `80` |
   | `DATA_DIR` | Where your Library, templates, exports, and settings are saved | `server/data` |
   | `OUTPUT_DIR` | Optional output folder. Must already exist | `/output` (`C:\output` on Windows) |

5. **Start it** from the `server` folder (`PUBLIC_DIR=../web` is relative to it). Leave the window open while you use Ahoy; press **Ctrl+C** to stop it. If it says the port is already in use (for example by a plain web server from the last option), stop that one or use another `PORT`, such as `1236`, and open that port instead.
   - **Mac / Linux:**

     ```bash
     PUBLIC_DIR=../web PORT=1234 node server.js
     ```

     With an output folder: `mkdir -p ~/ahoy-output`, then `PUBLIC_DIR=../web PORT=1234 OUTPUT_DIR=~/ahoy-output node server.js`
   - **Windows** (PowerShell):

     ```powershell
     $env:PUBLIC_DIR = "..\web"; $env:PORT = "1234"
     node server.js
     ```

     With an output folder: `mkdir C:\Plex\Ahoy`, then also run `$env:OUTPUT_DIR = "C:\Plex\Ahoy"` before `node server.js`. These settings last until you close that PowerShell window.
6. **Open** **http://localhost:1234**. **Settings → Storage Mode** should say *Current mode: Ahoy server*. Enter your `OUTPUT_DIR` folder (or a folder inside it, such as `C:\Plex\Ahoy\bumps`) under **Output folder** and click **Save**.

**Updating:** `git pull` (or download a new ZIP), then `npm install` in `server` again, and restart.

### Plain web server (browser only)

Serves just the editor, with no Ahoy server. Good for trying Ahoy out.

1. **Get the code** (see [Node server](#node-server), step 1).
2. **Start a web server in the `web` folder:**
   - **Windows** (PowerShell; install Python from [python.org](https://www.python.org/downloads/) or with `winget install Python.Python.3.12` if needed):

     ```powershell
     cd C:\path\to\ahoy\web
     py -m http.server 1234
     ```

   - **Mac / Linux:**

     ```bash
     cd /path/to/ahoy/web
     python3 -m http.server 1234
     ```

3. **Open** **http://localhost:1234** and leave the terminal open while you work.

**Limits:** your drafts, Library, templates, and fonts live only in that browser. **Clearing site data, using a private window, or switching browsers or devices loses everything**, so download your templates (**Library → Templates → Export**) as backups. Exports always download (there's no output folder), and **Export MP4** runs in the browser, which is slower and less reliable, especially in Firefox.

## Get started

Open Ahoy in your browser (see [Ways to run Ahoy](#ways-to-run-ahoy)). The first time, a short setup shows where your work is kept and walks you through your brand.

### Create your announcement

1. On first launch, fill in the short setup (or **Skip setup**). Then click **Templates** (top bar) to load a saved deck, **Load example** for a ready-made maintenance bump, or **+ Add card** to start fresh.
2. Click a card to expand it, then:
   - Type your **Text** (or leave blank if the card is image-only)
   - Set **Seconds** (or click **Suggested: X.Xs** to apply the recommended time)
   - Optionally **Add image** to add a picture (from your computer or the Library)
   - Optionally set **Font override** / **Size override** for that card only
   - Use **Text position** / **Image position** dropdowns, or click the card and **drag in the preview**
3. Use the **grip** (six dots) on a card to drag and reorder cards.
4. Optional: use the tabs below the cards. **Output**: set the export title (the year is added automatically), resolution, and FPS. **Background** and **Audio**: add a backdrop or music (a dot on the tab means one is set). **Text style**: set the default font (or **Add font** to bring your own), text color, fade, and grain; **Apply brand** sets this bump's font and colors to your brand. **Background** also has the background color. Delete a font from the list under the button or from the **Library**.
5. Click **Preview** to watch the full timeline. Click **Stop** when done.

### Export and use on Plex

1. Click **Export MP4**. Your browser downloads `Title (Year).mp4` (usually takes a few seconds) and a copy is kept under **Library → Exports**. In Ahoy server mode with an output folder saved, the file goes to that folder instead of downloading. You can play it in the preview area, then click **Back to editor** when you're ready to keep working.
2. Move the MP4 somewhere your Plex server can access — or, with the Ahoy server, set **Settings → Storage Mode → Output folder** once and exports land there automatically.
3. Follow **[Using your videos on Plex](#using-your-videos-on-plex)** below to set it up as a pre-roll (or use [NeXroll](https://github.com/JFLXCLOUD/NeXroll)).

**Tips:**

- Click a card to expand and edit it. Double-click text in the preview to edit in place (you can resize the edit box if you need more room). Click anywhere else or press **Esc** to collapse it.
- Refresh the page anytime — your draft should still be there.
- **Mute background video sound** only affects a video backdrop — not music under **Audio**.
- Export clears the edit outlines automatically — your MP4 won't have yellow/blue boxes.
- If **Export** is greyed out, a card is empty — add text or an image to every card.
- Your draft remembers Library files by reference, so big images, audio, and videos come back after a refresh. If you delete a file from the Library, a draft or template that used it shows it as missing.

## Using your videos on Plex

Once you've exported a bump from Ahoy, you need to get it in front of your users. Two main approaches:

| Method | Good for | Status |
|--------|----------|--------|
| **Pre-rolls** | Time-sensitive notices before movies | Documented below |
| **Home screen collection** | Ongoing notices and how-tos users can rewatch | Documented below |

### Pre-rolls (play before movies)

Good for maintenance windows, outages, and "heads up" messages that play before a movie starts.

1. **Copy your exported MP4** somewhere your Plex server can read (local disk, NAS share, etc.).
2. **Tell Plex about it** using one of the options below.

#### Option A — Plex built-in pre-rolls

In **Plex Web App**, open your server → click the **Settings** wrench → **Settings** → **Server** → **Extras**.

Under **Movie pre-roll video**, enter the **full path** to your exported file, for example:

```
/mnt/user/media/prerolls/maintenance.mp4
```

Plex docs: [Extras (pre-rolls & Cinema Trailers)](https://support.plex.tv/articles/202920803-extras/)

**Multiple pre-rolls:**

- **Comma** — play all listed videos in order: `preroll-1.mp4,preroll-2.mp4`
- **Semicolon** — pick one at random: `preroll-1.mp4;preroll-2.mp4`

Do not add spaces around the separators.

#### Option B — [NeXroll](https://github.com/JFLXCLOUD/NeXroll) (recommended for ongoing use)

[NeXroll](https://github.com/JFLXCLOUD/NeXroll) is a preroll manager for Plex (and Jellyfin/Emby). Upload bumps, organize them, schedule which play when, and apply paths to Plex from a web UI — handy if you rotate announcements or run more than one pre-roll.

#### Important — your users must have Cinema Trailers enabled

Pre-rolls only play when Cinema Trailers is turned on. From Plex's docs:

> In order to have the "pre-roll" video(s) played, users will need to have the Cinema Trailers feature enabled in their Plex App. The **Enable Cinema Trailers** advanced library setting must also be enabled for the library.

So: server path configured ✓ is not enough — each viewer needs Cinema Trailers on in their client **and** in that library's advanced settings. Worth mentioning to your users when you roll out announcements.

### Home screen collection (see it when they open Plex)

Good for library updates, recurring notices, short how-tos, and anything users should spot (and rewatch) on their own — without needing Cinema Trailers or starting a movie.

Unlike pre-rolls, a home collection does **not** depend on each viewer enabling Cinema Trailers. They open Plex, see your **Announcements** row, and watch when they want.

1. **Copy your exported MP4** into a folder your Plex server can read (same as pre-rolls — local disk, NAS share, etc.).
2. **Add that folder to a library.** Open the library → **Manage Library** → **Edit** → **Add folders** → add your announcements folder. Let Plex scan until the videos appear.
3. **Tag each announcement into a collection.** Click the pencil on an announcement → **Tags** → **Collections** → add or create an **Announcements** collection (repeat for each video you want in the hub).
4. **Pin the collection to Friends' Home.** Either:
   - Open the **Announcements** collection → click the **⋯** on the collection poster → **Visible on** → **Friends' Home**, or
   - **Settings** → **Manage** → **Libraries** → **Manage Recommendations** → check **Friends' Home** for the collection and drag it to the top so it shows first.

Your friends see the **Announcements** collection as soon as they open Plex and can check for new videos on their own.

**Tips:**

- **Name files clearly** — e.g. `Server Announcement 2026-07-10.mp4` or `How to Watchlist.mp4` so users know what they're opening.
- **Use your logo as the collection poster** — edit the collection poster so the hub is recognizable on the home screen. You can also set a custom poster per video if you want.
- **Keep the collection current** — remove old announcements from the collection (or library) when they're no longer relevant so the hub stays useful.
- **Rescan after uploads** — after you drop a new MP4 in the folder, run a library scan so it shows up in Plex quickly.
- **Pair with pre-rolls if you want both** — urgent "heads up" in a pre-roll, plus the same (or older) announcements in the home collection for anyone who missed them.

#### Agregarr (optional)

The steps above use only Plex. If you already run [Agregarr](https://github.com/agregarr/agregarr), it can make the same setup easier — especially pinning your **Announcements** collection to the top of Friends' Home without digging through server recommendation settings.

## Recent improvements

- **Storage Mode** — **Settings → Storage Mode** shows whether your work is on the Ahoy server or only in this browser, and the two mode cards are the selector: with a server running, pick **Ahoy server** (shared storage, exports saved to the output folder) or **Browser only**. It's also the first setup step.
- **Brand and first-run setup** — Your Plex server's name, logo, colors picked from your logo, default font, and sign-off, used to start every new bump. A short setup walks you through it on first launch, with an illustration of how it looks on your viewers' Plex Home.
- **Built-in help** — Section summaries and a help tip on every control (hover, keyboard focus, or press and hold).
- **Library** — One place for images, audio, backgrounds, fonts, templates, and exports, with **Upload from computer** / **Choose from library** on every upload button.
- **Output folder** — In Ahoy server mode, exports are saved straight into a server folder as `Title (Year)/Title (Year).mp4` instead of downloading. **Save** tests the path first and shows the result; **Test** checks it without saving.
- **Sharper exports** — With the Ahoy server, every browser's export is encoded on the server, so detailed backgrounds no longer blur for a moment partway through, and the audio is AAC.
- **Templates** — Save and load reusable decks from the top bar (including optional music and background). Export a single file with all of a template's media and fonts, and import it anywhere.
- **Preview progress** — While previewing, a progress bar and timer show how far through the bump you are.
- **After export** — Watch the finished video in the app, then **Back to editor** (or start editing again) to keep working.
- **Easier in-preview editing** — Double-click text to edit in place; the edit box stays aligned with your layout and can be resized.
- **Draft auto-save** — Your cards, timing, audio, and background come back after a browser refresh.
- **Safer clears** — **Clear cards**, **Clear all**, and **Load example** ask for confirmation first.
- **Media previews** — Hear uploaded audio in the editor; see a thumbnail for image or video backgrounds.

## Planned

- **Plex** (coming soon) — Publish bumps as pre-rolls and keep your announcements collection up to date from Ahoy.
- **Tautulli** (coming soon) — See who has watched each announcement so you can re-run bumps for people who missed them.
- Optional basic auth for homelab deployments

## Credits & lineage

**Ahoy** is a fork and rebrand of [Matthunker/as-bump-maker](https://github.com/Matthunker/as-bump-maker).

The original project targets [Tunarr](https://github.com/chrisbenincasa/tunarr) and live-TV bump interstitials. Matthunker did the heavy lifting on the core bump engine, canvas rendering, and export pipeline — this project builds on that work and repurposes it for Plex server announcements.

Thanks to **Matthunker** for the original app and Docker image (`matthuey/as-bump-maker`).

Run **Ahoy** with Docker (see [Docker](#docker)):

```bash
docker run --rm -p 1234:80 ghcr.io/lawgics/ahoy:latest
```

The upstream **as-bump-maker** image does not include Ahoy features (per-card images, drag editing, Plex-focused example, etc.):

```bash
docker run --rm -p 5173:80 matthuey/as-bump-maker:latest
```

## Notes

- Export works in **Firefox, Chrome, and Edge** when running the Ahoy server (Docker or Node). MP4 conversion happens on the server — the finished file downloads to your browser.
- With the Ahoy server, exports are kept under **Library → Exports**. In Ahoy server mode they're written to the output folder instead of downloading; in Browser only mode they download. With a plain static server they're kept in your browser.
- Drafts are stored in your browser only (they point at Library files). Clearing site data for this app removes the draft — and, without the Ahoy server, the browser Library too.
