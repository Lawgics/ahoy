# [ahoy] — ahoy-bump-maker

**Short Adult Swim–style videos for your Plex users — announcements, how-tos, and more.**

## Why this exists

Self-hosted Plex admins often struggle to reach everyone on the server:

- **Group texts** expose phone numbers and are easy to mute
- **Discord** only works if every viewer actually uses it
- **Email** gets ignored or lost

Your users already open Plex to watch something. **[ahoy]** lets you meet them there — create simple Adult Swim–style bump videos for whatever you need to say: maintenance windows, library updates, new features, or a quick how-to (e.g. screenshots + short text walking someone through Watchlisting so they can request titles from you). Export an MP4 and deliver it on Plex as a **pre-roll** or a pinned **home screen** collection.

## See it in action

### Example output

![Example output](assets/example-output.gif)

### Demo

_App walkthrough (screen recording) coming soon._

## What you can do

[ahoy] is a small browser app — no video editor to learn. You build a short bump slide-by-slide, preview it, and download an MP4 for Plex.

- **Create a multi-part bump** — Add cards (like slides). Each card shows for a few seconds, one after another — perfect for "hey everyone" → the news → a sign-off, or step-by-step how-tos.
- **Use text, images, or both** — Type your message, add a logo, screenshot, or photo, or combine them on the same card (e.g. a UI screenshot + a one-line tip).
- **Teach a quick workflow** — Drop screenshots onto cards and walk users through a process in the same format as an announcement — no full video editor required.
- **Control timing** — Set how long each card stays on screen. Not sure? Click the **Suggested** time under Seconds and it picks a readable length based on the card's word and character count.
- **Style text per card** — Set a default font under **Text style**, then override font or size on individual cards (e.g. a quiet `[ahoy]` whisper on the last card).
- **Keep everything in a Library** — The **Library** tab holds your images and logos, audio, background images/videos, and fonts, plus saved templates and past exports. Browse, filter, rename, delete, or drag in a batch of files at once. Every upload button in the editor offers **Upload from computer** or **Choose from library**, and anything you upload from your computer lands in the Library automatically. In Docker it's all saved on the server; when running from source with a plain static server it's saved in your browser.
- **Use your own fonts** — **Add font** (TTF, OTF, WOFF, WOFF2) under **Text style**. Fonts show up under **Your fonts** in every font menu, previewed in their own typeface, and render in the preview and exported MP4.
- **Position everything visually** — Click a card, then drag text and images in the preview until the layout looks right. No coordinate math.
- **Add atmosphere (optional)** — Background image or video (with mute/loop controls), light grain, quick fades, background music — or skip all of it and keep the classic black bump look.
- **Choose output size and name** — **Output** sets the export **Title** (files are named `Title (Year).mp4` using the current year), resolution, and FPS; font size scales automatically when you change resolution.
- **Preview the full video** — Hit **Preview** to watch the whole bump; a progress bar shows how far you are.
- **Export an MP4** — One click downloads a file you can drop into Plex pre-rolls, NeXroll, or a media folder. Each export is also kept under **Library → Exports** to re-download later. After export you can play the result in the app, then go back to editing.
- **Save exports to a server folder (Docker)** — Mount a host folder at `/output`, then turn on **Settings → Output folder** and enter a path inside it (**Test** checks it's writable). Exports are then saved to `<folder>/<Title> (<Year>)/<Title> (<Year>).mp4` instead of downloading (grab a copy anytime from **Library → Exports**). Existing files are never overwritten: a second export with the same name becomes `<Title> 2 (<Year>)`, then `3`, and so on.
- **Pick up where you left off** — Your work saves automatically in the browser while you edit.
- **Save templates** — Use **Templates** in the top bar to save a reusable deck (greeting, logo, sign-off, music, and more) and load it for the next video. Manage them in **Library → Templates**; **Export** makes a single file that includes the template's images, audio, background, and fonts, and **Import template** brings it back on any install.
- **Preview media** — Play audio and check background files in the editor before you export.

## Get started

Everything runs in your **web browser**. You edit on your PC; the finished MP4 goes on your Plex server. No install wizard — just open the app, make your bump, export, done.

### Docker (recommended for homelab)

Paste into **Dockhand**, **Dockge**, Portainer, or any Compose host:

```yaml
services:
  ahoy:
    image: ghcr.io/lawgics/ahoy-bump-maker:latest
    container_name: ahoy
    ports:
      - "1234:80"
    volumes:
      - ahoy-data:/data
    restart: unless-stopped

volumes:
  ahoy-data:
```

The `ahoy-data` volume keeps your Library (images, audio, backgrounds, fonts), templates, exports, and settings across container updates.

**Optional: save exports to a folder on the server.** Add a second mount, then in the app turn on **Settings → Output folder** and enter `/output` (or a folder inside it). **Test** checks the path is inside `/output`, exists or can be created, and is writable; **Save** runs the same check.

```yaml
    volumes:
      - ahoy-data:/data
      - /path/on/host/ahoy-output:/output
```

Each export is then saved as `/output/<Title> (<Year>)/<Title> (<Year>).mp4` (or inside the subfolder you pick) instead of downloading to your browser; download a copy from **Library → Exports** if you need one. With the switch off (or no path saved), exports download as usual. **Library → Exports** shows where each one went. The container writes as root, so check the files' owner if another app (Plex, for example) can't read them.

Or from a git clone:

```bash
git clone https://github.com/Lawgics/ahoy-bump-maker.git
cd ahoy-bump-maker
docker compose up -d
```

Open **http://localhost:1234** (or `http://<your-server-ip>:1234`).

**Updates:** pull the latest image and recreate the container:

```bash
docker compose pull
docker compose up -d
```

### Run from source (optional)

**Option A — Download**

1. Open this repo on GitHub → green **Code** button → **Download ZIP**
2. Unzip it somewhere simple, e.g. `C:\Users\You\ahoy-bump-maker`
3. Inside that folder, open the **`web`** folder — that's the app

**Option B — Git**

```bash
git clone https://github.com/Lawgics/ahoy-bump-maker.git
cd ahoy-bump-maker/web
```

**Start a local server** in the **`web`** folder:

Windows (PowerShell):

```powershell
cd C:\path\to\ahoy-bump-maker\web
py -m http.server 1234
```

Mac / Linux:

```bash
cd /path/to/ahoy-bump-maker/web
python3 -m http.server 1234
```

Leave that window open while you work. Open **http://localhost:1234**.

For the most reliable **Export MP4** experience (especially in Firefox), use the Docker image above.

### Create your announcement

1. Click **Templates** (top bar) to load a saved deck, **Load example** for a ready-made maintenance bump, or **+ Add card** to start fresh.
2. Click a card to expand it, then:
   - Type your **Text** (or leave blank if the card is image-only)
   - Set **Seconds** (or click **Suggested: X.Xs** to apply the recommended time)
   - Optionally **Add image** to add a picture (from your computer or the Library)
   - Optionally set **Font override** / **Size override** for that card only
   - Use **Text position** / **Image position** dropdowns, or click the card and **drag in the preview**
3. Use the **grip** (six dots) on a card to drag and reorder cards.
4. Optional: use the tabs below the cards. **Output**: set the export title (the year is added automatically), resolution, and FPS. **Background** and **Audio**: add a backdrop or music (a dot on the tab means one is set). **Text style**: set the default font (or **Add font** to bring your own), fade, and grain. Delete a font from the list under the button or from the **Library**.
5. Click **Preview** to watch the full timeline. Click **Stop** when done.

### Export and use on Plex

1. Click **Export MP4**. Your browser downloads `Title (Year).mp4` (usually takes a few seconds) and a copy is kept under **Library → Exports**. If an output folder is set (Docker), the file goes to that folder instead of downloading. You can play it in the preview area, then click **Back to editor** when you're ready to keep working.
2. Move the MP4 somewhere your Plex server can access — or, with Docker, set **Settings → Output folder** once and exports land there automatically.
3. Follow **[Using your videos on Plex](#using-your-videos-on-plex)** below to set it up as a pre-roll (or use [NeXroll](https://github.com/JFLXCLOUD/NeXroll)).

**Tips:**

- Click a card to expand and edit it. Double-click text in the preview to edit in place (you can resize the edit box if you need more room). Click anywhere else or press **Esc** to collapse it.
- Refresh the page anytime — your draft should still be there.
- **Mute background video sound** only affects a video backdrop — not music under **Audio**.
- Export clears the edit outlines automatically — your MP4 won't have yellow/blue boxes.
- If **Export** is greyed out, a card is empty — add text or an image to every card.
- Your draft remembers Library files by reference, so big images, audio, and videos come back after a refresh. If you delete a file from the Library, a draft or template that used it shows it as missing.

## Using your videos on Plex

Once you've exported a bump from [ahoy], you need to get it in front of your users. Two main approaches:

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

- **Library** — One place for images, audio, backgrounds, fonts, templates, and exports, with **Upload from computer** / **Choose from library** on every upload button.
- **Output folder** — With Docker, an On/Off switch saves exports straight into a mounted server folder as `Title (Year)/Title (Year).mp4` instead of downloading, with a **Test** button to check the path.
- **Templates** — Save and load reusable decks from the top bar (including optional music and background). Export a single file with all of a template's media and fonts, and import it anywhere.
- **Preview progress** — While previewing, a progress bar and timer show how far through the bump you are.
- **After export** — Watch the finished video in the app, then **Back to editor** (or start editing again) to keep working.
- **Easier in-preview editing** — Double-click text to edit in place; the edit box stays aligned with your layout and can be resized.
- **Draft auto-save** — Your cards, timing, audio, and background come back after a browser refresh.
- **Safer clears** — **Clear cards**, **Clear all**, and **Load example** ask for confirmation first.
- **Media previews** — Hear uploaded audio in the editor; see a thumbnail for image or video backgrounds.

## Planned

- Optional basic auth for homelab deployments

## Credits & lineage

**[ahoy]** is a fork and rebrand of [Matthunker/as-bump-maker](https://github.com/Matthunker/as-bump-maker).

The original project targets [Tunarr](https://github.com/chrisbenincasa/tunarr) and live-TV bump interstitials. Matthunker did the heavy lifting on the core bump engine, canvas rendering, and export pipeline — this project builds on that work and repurposes it for Plex server announcements.

Thanks to **Matthunker** for the original app and Docker image (`matthuey/as-bump-maker`).

Run **[ahoy]** with Docker (see [Get started](#docker-recommended-for-homelab)):

```bash
docker run --rm -p 1234:80 ghcr.io/lawgics/ahoy-bump-maker:latest
```

The upstream **as-bump-maker** image does not include [ahoy] features (per-card images, drag editing, Plex-focused example, etc.):

```bash
docker run --rm -p 5173:80 matthuey/as-bump-maker:latest
```

## Notes

- Export works in **Firefox, Chrome, and Edge** when running the Docker image. MP4 conversion happens on the server — the finished file downloads to your browser.
- With Docker, exports are kept under **Library → Exports**. If you set an output folder they're written there instead of downloading; otherwise they download to your browser. With a plain static server they're kept in your browser.
- Drafts are stored in your browser only (they point at Library files). Clearing site data for this app removes the draft — and, without the Docker server, the browser Library too.
