import express from 'express';
import multer from 'multer';
import { spawn } from 'child_process';
import fs from 'fs/promises';
import { constants as fsConstants } from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = process.env.PUBLIC_DIR || path.join(__dirname, 'public');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 250 * 1024 * 1024 },
});

const app = express();

app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mux: 'ffmpeg' });
});

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `ffmpeg exited with code ${code}`));
    });
  });
}

app.post('/api/mux-mp4', upload.fields([
  { name: 'video', maxCount: 1 },
  { name: 'audio', maxCount: 1 },
]), async (req, res) => {
  const video = req.files?.video?.[0];
  if (!video) {
    res.status(400).send('Missing video file');
    return;
  }

  const audio = req.files?.audio?.[0];
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ahoy-'));
  const videoPath = path.join(tmpDir, 'input.webm');
  const audioPath = audio ? path.join(tmpDir, `audio.${extFromName(audio.originalname)}`) : null;
  const outputPath = path.join(tmpDir, 'output.mp4');

  try {
    await fs.writeFile(videoPath, video.buffer);
    if (audio && audioPath) await fs.writeFile(audioPath, audio.buffer);

    const args = ['-y', '-i', videoPath];
    if (audioPath) args.push('-i', audioPath);

    args.push(
      '-map', '0:v:0',
      ...(audioPath ? ['-map', '1:a:0'] : []),
      '-c:v', 'libx264',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      ...(audioPath ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']),
      ...(audioPath ? ['-shortest'] : []),
      '-movflags', '+faststart',
      outputPath,
    );

    await runFfmpeg(args);
    const mp4 = await fs.readFile(outputPath);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', 'attachment; filename="bump.mp4"');
    res.send(mp4);
  } catch (err) {
    console.error(err);
    res.status(500).send(String(err?.message || err));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
const outputRoot = path.resolve(process.env.OUTPUT_DIR || '/output');
const libraryDir = path.join(dataDir, 'library');
const libraryFilesDir = path.join(libraryDir, 'files');
const templatesDir = path.join(dataDir, 'templates');
const exportsDir = path.join(dataDir, 'exports');
const exportsFilesDir = path.join(exportsDir, 'files');
const settingsPath = path.join(dataDir, 'settings.json');
const uploadTmpDir = path.join(dataDir, 'tmp');

const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;
const MAX_FONT_BYTES = 10 * 1024 * 1024;
const ID_RE = /^[0-9a-f-]{36}$/;
// Library assets that ship with the web app (see BUILTIN_ASSETS in web/storage.js).
const BUILTIN_ASSET_IDS = new Set(['builtin-petra']);

const KIND_EXTS = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg'],
  video: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'],
  audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'weba'],
};
const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v',
  mkv: 'video/x-matroska', ogv: 'video/ogg',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg',
  oga: 'audio/ogg', opus: 'audio/opus', flac: 'audio/flac', weba: 'audio/webm',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
};
const EXT_BY_MIME = Object.fromEntries(Object.entries(MIME_BY_EXT).map(([ext, mime]) => [mime, ext]));

const diskUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdir(uploadTmpDir, { recursive: true }).then(() => cb(null, uploadTmpDir), cb);
    },
    filename: (_req, _file, cb) => cb(null, randomUUID()),
  }),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

function handleUpload(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File is larger than 1 GB.' });
        return;
      }
      if (err) { next(err); return; }
      next();
    });
  };
}

function createJsonIndex(file) {
  let lock = Promise.resolve();
  async function read() {
    try {
      const list = JSON.parse(await fs.readFile(file, 'utf8'));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }
  async function write(list) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(list, null, 2));
    await fs.rename(tmp, file);
  }
  // Serializes read-modify-write so concurrent requests don't drop entries.
  function mutate(fn) {
    const run = lock.then(async () => {
      const list = await read();
      const result = await fn(list);
      await write(list);
      return result;
    });
    lock = run.catch(() => {});
    return run;
  }
  return { read, mutate };
}

const libraryIndex = createJsonIndex(path.join(libraryDir, 'index.json'));
const exportsIndex = createJsonIndex(path.join(exportsDir, 'index.json'));

function sniffFontFormat(buf) {
  if (!buf || buf.length < 4) return null;
  const tag = buf.subarray(0, 4).toString('latin1');
  if (tag === 'wOFF') return 'woff';
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'OTTO') return 'otf';
  if (tag === 'true' || buf.readUInt32BE(0) === 0x00010000) return 'ttf';
  return null;
}

async function readHead(filePath, bytes = 4) {
  const fh = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await fh.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

async function detectAsset(filePath, originalName, mimetype) {
  const fontFormat = sniffFontFormat(await readHead(filePath));
  if (fontFormat) return { kind: 'font', ext: fontFormat };
  const ext = extFromName(originalName);
  for (const [kind, exts] of Object.entries(KIND_EXTS)) {
    if (exts.includes(ext)) return { kind, ext: ext === 'jpeg' ? 'jpg' : ext };
  }
  const mime = String(mimetype || '').toLowerCase();
  const kind = ['image', 'video', 'audio'].find((k) => mime.startsWith(`${k}/`));
  if (kind && EXT_BY_MIME[mime]) return { kind, ext: EXT_BY_MIME[mime] };
  return null;
}

function cleanName(raw, fallback) {
  return String(raw || '')
    .replace(/[\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 120) || fallback;
}

function baseName(originalName) {
  return String(originalName || '').replace(/\.[a-z0-9]{1,5}$/i, '');
}

function publicAsset(a) {
  return {
    id: a.id,
    kind: a.kind,
    name: a.name,
    ext: a.ext,
    mime: a.mime,
    size: a.size,
    createdAt: a.createdAt,
    url: `/api/library/${a.id}/file`,
  };
}

function setUntrustedFileHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
}

async function removeQuietly(p) {
  await fs.rm(p, { force: true }).catch(() => {});
}

// ---- Library ----

app.get('/api/library', async (req, res) => {
  const kinds = String(req.query.kind || '').split(',').map((k) => k.trim()).filter(Boolean);
  const list = await libraryIndex.read();
  const items = kinds.length ? list.filter((a) => kinds.includes(a.kind)) : list;
  res.json({ assets: items.map(publicAsset) });
});

app.post('/api/library', handleUpload(diskUpload.array('files', 100)), async (req, res) => {
  const files = req.files || [];
  if (!files.length) {
    res.status(400).json({ error: 'No files uploaded.' });
    return;
  }
  const assets = [];
  const errors = [];
  for (const file of files) {
    try {
      const detected = await detectAsset(file.path, file.originalname, file.mimetype);
      if (!detected) {
        errors.push({ name: file.originalname, error: 'Unsupported file type.' });
        await removeQuietly(file.path);
        continue;
      }
      if (detected.kind === 'font' && file.size > MAX_FONT_BYTES) {
        errors.push({ name: file.originalname, error: 'Font is larger than 10 MB.' });
        await removeQuietly(file.path);
        continue;
      }
      const id = randomUUID();
      await fs.mkdir(libraryFilesDir, { recursive: true });
      await fs.rename(file.path, path.join(libraryFilesDir, `${id}.${detected.ext}`));
      const item = {
        id,
        kind: detected.kind,
        name: cleanName(baseName(file.originalname), 'Untitled'),
        ext: detected.ext,
        mime: MIME_BY_EXT[detected.ext] || 'application/octet-stream',
        size: file.size,
        createdAt: new Date().toISOString(),
      };
      await libraryIndex.mutate((list) => { list.push(item); });
      assets.push(publicAsset(item));
    } catch (err) {
      console.error(err);
      errors.push({ name: file.originalname, error: 'Could not save file.' });
      await removeQuietly(file.path);
    }
  }
  res.status(assets.length ? 201 : 415).json({ assets, errors });
});

app.get('/api/library/:id/file', async (req, res) => {
  const { id } = req.params;
  if (!ID_RE.test(id)) { res.status(404).end(); return; }
  const asset = (await libraryIndex.read()).find((a) => a.id === id);
  if (!asset) { res.status(404).end(); return; }
  setUntrustedFileHeaders(res);
  res.setHeader('Content-Type', asset.mime || 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(path.join(libraryFilesDir, `${asset.id}.${asset.ext}`), (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

app.patch('/api/library/:id', express.json(), async (req, res) => {
  const { id } = req.params;
  const name = cleanName(req.body?.name, '');
  if (!ID_RE.test(id) || !name) { res.status(400).json({ error: 'A name is required.' }); return; }
  const updated = await libraryIndex.mutate((list) => {
    const asset = list.find((a) => a.id === id);
    if (asset) asset.name = name;
    return asset;
  });
  if (!updated) { res.status(404).json({ error: 'Not found.' }); return; }
  res.json({ asset: publicAsset(updated) });
});

app.delete('/api/library/:id', async (req, res) => {
  const { id } = req.params;
  if (!ID_RE.test(id)) { res.status(404).json({ error: 'Not found.' }); return; }
  const removed = await libraryIndex.mutate((list) => {
    const i = list.findIndex((a) => a.id === id);
    return i >= 0 ? list.splice(i, 1)[0] : null;
  });
  if (!removed) { res.status(404).json({ error: 'Not found.' }); return; }
  await removeQuietly(path.join(libraryFilesDir, `${removed.id}.${removed.ext}`));
  res.json({ ok: true });
});

// ---- Templates ----

const MAX_TEMPLATE_NAME = 80;

function templatePath(id) {
  return path.join(templatesDir, `${id}.json`);
}

async function readTemplate(id) {
  try {
    return JSON.parse(await fs.readFile(templatePath(id), 'utf8'));
  } catch {
    return null;
  }
}

async function listTemplates() {
  let names = [];
  try { names = await fs.readdir(templatesDir); } catch { return []; }
  const out = [];
  for (const file of names) {
    const m = file.match(/^([0-9a-f-]{36})\.json$/);
    if (!m) continue;
    const t = await readTemplate(m[1]);
    if (t) out.push(t);
  }
  return out;
}

function templateSummary(t) {
  return {
    id: t.id,
    name: t.name,
    savedAt: t.savedAt,
    cardCount: Array.isArray(t.cards) ? t.cards.length : 0,
    hasAudio: !!t.audio,
    hasBackground: !!t.background,
  };
}

let templatesLock = Promise.resolve();
function withTemplatesLock(fn) {
  const run = templatesLock.then(fn, fn);
  templatesLock = run.catch(() => {});
  return run;
}

function validTemplateBody(body) {
  return body && typeof body === 'object' && Array.isArray(body.cards) && body.cards.length > 0;
}

async function findTemplateByName(name, exceptId) {
  const key = name.toLowerCase();
  return (await listTemplates()).find((t) => t.id !== exceptId && String(t.name).toLowerCase() === key) || null;
}

async function writeTemplate(record) {
  await fs.mkdir(templatesDir, { recursive: true });
  const tmp = `${templatePath(record.id)}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(record, null, 2));
  await fs.rename(tmp, templatePath(record.id));
}

const templateJson = express.json({ limit: '5mb' });

app.get('/api/templates', async (_req, res) => {
  const list = await listTemplates();
  list.sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }));
  res.json({ templates: list.map(templateSummary) });
});

app.get('/api/templates/:id', async (req, res) => {
  const { id } = req.params;
  const t = ID_RE.test(id) ? await readTemplate(id) : null;
  if (!t) { res.status(404).json({ error: 'Not found.' }); return; }
  res.json({ template: t });
});

app.post('/api/templates', templateJson, async (req, res) => {
  const body = req.body;
  const name = cleanName(body?.name, '').slice(0, MAX_TEMPLATE_NAME);
  if (!validTemplateBody(body) || !name) {
    res.status(400).json({ error: 'A template needs a name and at least one card.' });
    return;
  }
  const result = await withTemplatesLock(async () => {
    const clash = await findTemplateByName(name);
    if (clash) return { clash };
    const record = { ...body, id: randomUUID(), name, savedAt: new Date().toISOString() };
    await writeTemplate(record);
    return { record };
  });
  if (result.clash) {
    res.status(409).json({ error: 'A template with that name already exists.', id: result.clash.id });
    return;
  }
  res.status(201).json({ template: templateSummary(result.record) });
});

app.put('/api/templates/:id', templateJson, async (req, res) => {
  const { id } = req.params;
  const body = req.body;
  const name = cleanName(body?.name, '').slice(0, MAX_TEMPLATE_NAME);
  if (!ID_RE.test(id) || !validTemplateBody(body) || !name) {
    res.status(400).json({ error: 'A template needs a name and at least one card.' });
    return;
  }
  const result = await withTemplatesLock(async () => {
    if (!(await readTemplate(id))) return { missing: true };
    if (await findTemplateByName(name, id)) return { clash: true };
    const record = { ...body, id, name, savedAt: new Date().toISOString() };
    await writeTemplate(record);
    return { record };
  });
  if (result.missing) { res.status(404).json({ error: 'Not found.' }); return; }
  if (result.clash) { res.status(409).json({ error: 'A template with that name already exists.' }); return; }
  res.json({ template: templateSummary(result.record) });
});

app.patch('/api/templates/:id', express.json(), async (req, res) => {
  const { id } = req.params;
  const name = cleanName(req.body?.name, '').slice(0, MAX_TEMPLATE_NAME);
  if (!ID_RE.test(id) || !name) { res.status(400).json({ error: 'A name is required.' }); return; }
  const result = await withTemplatesLock(async () => {
    const t = await readTemplate(id);
    if (!t) return { missing: true };
    if (await findTemplateByName(name, id)) return { clash: true };
    t.name = name;
    await writeTemplate(t);
    return { record: t };
  });
  if (result.missing) { res.status(404).json({ error: 'Not found.' }); return; }
  if (result.clash) { res.status(409).json({ error: 'A template with that name already exists.' }); return; }
  res.json({ template: templateSummary(result.record) });
});

app.delete('/api/templates/:id', async (req, res) => {
  const { id } = req.params;
  if (!ID_RE.test(id)) { res.status(404).json({ error: 'Not found.' }); return; }
  const removed = await withTemplatesLock(async () => {
    if (!(await readTemplate(id))) return false;
    await fs.rm(templatePath(id), { force: true });
    return true;
  });
  if (!removed) { res.status(404).json({ error: 'Not found.' }); return; }
  res.json({ ok: true });
});

// ---- Settings ----

async function readSettings() {
  try {
    const s = JSON.parse(await fs.readFile(settingsPath, 'utf8'));
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}

async function writeSettings(s) {
  await fs.mkdir(dataDir, { recursive: true });
  const tmp = `${settingsPath}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(s, null, 2));
  await fs.rename(tmp, settingsPath);
}

// Brand and output-folder saves can land together; serialize read-modify-write.
let settingsChain = Promise.resolve();
function withSettingsLock(fn) {
  const run = settingsChain.then(fn, fn);
  settingsChain = run.catch(() => {});
  return run;
}

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const BRAND_TEXT_FIELDS = {
  serverName: 80,
  collectionTitle: 120,
  signOffName: 80,
  fontFamily: 300,
};

function cleanHex(v) {
  const s = String(v || '').trim();
  return HEX_COLOR_RE.test(s) ? s.toLowerCase() : null;
}

// Keeps only known fields with sane sizes; the editor owns the meaning of each one.
// touch=false keeps updatedAt (used when reading a saved brand back).
function cleanBrand(raw, { touch = true } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.signOffName == null && (raw.signOffTag || raw.ownerName)) {
    // Before "Sign-off name": the tag was what showed on the last card, so it wins over the owner name.
    raw = { ...raw, signOffName: raw.signOffTag || raw.ownerName };
  }
  const brand = {};
  for (const [k, max] of Object.entries(BRAND_TEXT_FIELDS)) {
    brand[k] = String(raw[k] ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  }
  const logo = raw.logo;
  const logoId = String(logo?.assetId || '');
  brand.logo = logo && (ID_RE.test(logoId) || BUILTIN_ASSET_IDS.has(logoId))
    ? { assetId: logo.assetId, name: String(logo.name || 'Logo').slice(0, 200) }
    : null;
  brand.palette = (Array.isArray(raw.palette) ? raw.palette : []).map(cleanHex).filter(Boolean).slice(0, 8);
  const colors = raw.colors && typeof raw.colors === 'object' ? raw.colors : {};
  brand.colors = {
    background: cleanHex(colors.background) || '#000000',
    text: cleanHex(colors.text) || '#ffffff',
    accent: cleanHex(colors.accent) || '#ffffff',
  };
  brand.colorsCustom = !!raw.colorsCustom;
  brand.updatedAt = touch || typeof raw.updatedAt !== 'string' ? new Date().toISOString() : raw.updatedAt.slice(0, 40);
  return brand;
}

// Windows paths are case-insensitive, so C:\Plex\Ahoy and c:\plex\ahoy are the same folder.
const pathKey = process.platform === 'win32' ? (p) => p.toLowerCase() : (p) => p;

function isInsideOutputRoot(p) {
  const root = pathKey(outputRoot);
  const v = pathKey(p);
  return v === root || v.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
}

function resolveOutputFolder(raw) {
  const value = String(raw || '').trim();
  if (!value) return { folder: '' };
  const resolved = path.resolve(outputRoot, value);
  if (!isInsideOutputRoot(resolved)) {
    return { error: `Path must be inside ${outputRoot} (for example ${outputRoot} or ${path.join(outputRoot, 'bumps')}).` };
  }
  return { folder: resolved };
}

function notMountedMessage() {
  return `${outputRoot} isn't available. With Docker, map a host folder to it in your compose file (for example "- /path/on/host:${outputRoot}") and recreate the container; running the server directly, create the folder or set OUTPUT_DIR to an existing one.`;
}

// Checks the folder is inside the mount, exists or can be created, and accepts a
// write + delete. With keep=false, folders created only for the check are removed.
async function checkOutputFolder(raw, { keep = true } = {}) {
  if (!String(raw || '').trim()) return { error: 'Folder path is required.' };
  const { folder, error } = resolveOutputFolder(raw);
  if (error) return { error };
  if (!(await isDirectory(outputRoot))) return { error: notMountedMessage() };
  let created = null;
  try {
    const st = await fs.stat(folder).catch(() => null);
    if (st && !st.isDirectory()) return { error: `${folder} is a file, not a folder.` };
    if (!st) created = await fs.mkdir(folder, { recursive: true });
  } catch (err) {
    return { error: `Not writable: can't create ${folder} (${err.code || err.message}). Check the folder's permissions on the host.` };
  }
  const probe = path.join(folder, `.ahoy-write-test-${randomUUID()}`);
  try {
    await fs.writeFile(probe, 'ok');
    await fs.unlink(probe);
  } catch (err) {
    await removeQuietly(probe);
    if (created && !keep) await fs.rm(created, { recursive: true, force: true }).catch(() => {});
    return { error: `Not writable: ${folder} (${err.code || err.message}). Check the folder's permissions on the host.` };
  }
  if (created && !keep) await fs.rm(created, { recursive: true, force: true }).catch(() => {});
  const note = created ? (keep ? ' (created)' : " (doesn't exist yet; it will be created on Save)") : '';
  return { folder, message: `OK: ${folder} is writable${note}.` };
}

async function isDirectory(p) {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}

// Before Storage Mode, a server always held the Library and outputEnabled only chose where exports
// went. Those installs become 'server' so their Library stays visible; with no folder saved, the
// editor asks for one or offers Browser only.
function storageMode(s) {
  return s.storageMode === 'browser' ? 'browser' : 'server';
}

async function publicSettings() {
  const s = await readSettings();
  const outputRootAvailable = await isDirectory(outputRoot);
  const mode = storageMode(s);
  return {
    storageMode: mode,
    outputFolder: s.outputFolder || '',
    outputRoot,
    outputRootAvailable,
    outputActive: mode === 'server' && !!s.outputFolder && outputRootAvailable,
    brand: s.brand ? cleanBrand(s.brand, { touch: false }) : null,
    setupDone: !!s.setupDone,
  };
}

app.get('/api/settings', async (_req, res) => {
  res.json({ settings: await publicSettings() });
});

app.put('/api/settings', express.json({ limit: '256kb' }), (req, res) => withSettingsLock(async () => {
  const body = req.body || {};
  const s = await readSettings();
  if (body.brand !== undefined) s.brand = cleanBrand(body.brand);
  if (body.setupDone !== undefined) s.setupDone = !!body.setupDone;
  if (body.storageMode !== undefined) {
    if (!['server', 'browser'].includes(body.storageMode)) { res.status(400).json({ error: 'storageMode must be "server" or "browser".' }); return; }
    s.storageMode = body.storageMode;
  }
  // Saving a folder is also its test, so the editor can show the same result as Test.
  // An empty path clears the saved folder (exports download until a new one is saved).
  let message;
  if (body.outputFolder !== undefined) {
    if (!String(body.outputFolder || '').trim()) {
      delete s.outputFolder;
    } else {
      const check = await checkOutputFolder(body.outputFolder);
      if (check.error) { res.status(400).json({ error: check.error }); return; }
      s.outputFolder = check.folder;
      message = check.message;
    }
  }
  s.storageMode = storageMode(s);
  delete s.outputEnabled;
  await writeSettings(s);
  res.json({ settings: await publicSettings(), ...(message ? { message } : {}) });
}));

// Back to first run: brand, setup progress, Storage Mode and output folder. The Library,
// templates and exports are separate and stay.
app.post('/api/settings/reset', (_req, res) => withSettingsLock(async () => {
  const s = await readSettings();
  for (const key of ['brand', 'setupDone', 'storageMode', 'outputFolder', 'outputEnabled']) delete s[key];
  await writeSettings(s);
  res.json({ settings: await publicSettings() });
}));

app.post('/api/settings/test-output', express.json(), async (req, res) => {
  const result = await checkOutputFolder(req.body?.outputFolder, { keep: false });
  if (result.error) { res.status(400).json({ ok: false, error: result.error }); return; }
  res.json({ ok: true, folder: result.folder, message: result.message });
});

// ---- Exports ----

function cleanTitle(raw) {
  return String(raw || '')
    .replace(/\s*:\s*/g, ' - ')
    .replace(/[/\\]+/g, ' ')
    .replace(/[\u0000-\u001f<>"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120) || 'Bump';
}

function cleanYear(raw) {
  const y = Number.parseInt(raw, 10);
  return Number.isFinite(y) && y >= 1900 && y <= 9999 ? y : new Date().getFullYear();
}

function exportFileTitle(e) {
  return e.fileTitle || `${e.title} (${e.year})`;
}

// Plex reads "Name (Year)" with the year last, so the counter goes inside the
// title ("Name 2 (Year)") rather than after the year, where Plex would ignore it
// and treat the copies as one movie.
async function claimOutputDir(folder, title, year) {
  await fs.mkdir(folder, { recursive: true });
  for (let n = 1; n < 1000; n++) {
    const fileTitle = n === 1 ? `${title} (${year})` : `${title} ${n} (${year})`;
    const dir = path.join(folder, fileTitle);
    try {
      await fs.mkdir(dir);
      return { dir, fileTitle };
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
  throw new Error('Too many exports with this name.');
}

const ART_KINDS = ['poster'];
const MAX_ART_BYTES = 50 * 1024 * 1024;

// Plex reads poster.jpg as JPEG or PNG; the extension follows the file's real type.
async function artExt(file) {
  if (!file || file.size > MAX_ART_BYTES) return null;
  const fh = await fs.open(file.path, 'r');
  try {
    const { buffer } = await fh.read(Buffer.alloc(8), 0, 8, 0);
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
    if (buffer.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    return null;
  } finally {
    await fh.close();
  }
}

function publicExport(e) {
  return {
    id: e.id,
    title: e.title,
    year: e.year,
    fileName: `${exportFileTitle(e)}.mp4`,
    size: e.size,
    createdAt: e.createdAt,
    outputPath: e.outputPath || null,
    destination: e.destination || null,
    outputError: e.outputError || null,
    artFiles: e.artFiles || [],
    url: `/api/exports/${e.id}/file`,
  };
}

app.post('/api/exports', handleUpload(diskUpload.fields([
  { name: 'video', maxCount: 1 }, { name: 'poster', maxCount: 1 }, { name: 'nfo', maxCount: 1 },
])), async (req, res) => {
  const file = req.files?.video?.[0];
  const art = ART_KINDS.map((kind) => ({ kind, file: req.files?.[kind]?.[0] })).filter((a) => a.file);
  const nfoFile = req.files?.nfo?.[0];
  if (!file) {
    for (const a of art) await removeQuietly(a.file.path);
    await removeQuietly(nfoFile?.path);
    res.status(400).json({ error: 'Missing video file.' });
    return;
  }
  const entry = {
    id: randomUUID(),
    title: cleanTitle(req.body?.title),
    year: cleanYear(req.body?.year),
    size: file.size,
    createdAt: new Date().toISOString(),
    outputPath: null,
  };
  try {
    await fs.mkdir(exportsFilesDir, { recursive: true });
    const stored = path.join(exportsFilesDir, `${entry.id}.mp4`);
    await fs.rename(file.path, stored);

    let outputError = null;
    const settings = await readSettings();
    const outputFolder = storageMode(settings) === 'server' ? settings.outputFolder : '';
    if (outputFolder) {
      const { folder, error } = resolveOutputFolder(outputFolder);
      if (error || !(await isDirectory(outputRoot))) {
        outputError = error || notMountedMessage();
      } else {
        try {
          const { dir, fileTitle } = await claimOutputDir(folder, entry.title, entry.year);
          const target = path.join(dir, `${fileTitle}.mp4`);
          try {
            await fs.copyFile(stored, target, fsConstants.COPYFILE_EXCL);
          } catch (err) {
            await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
            throw err;
          }
          entry.fileTitle = fileTitle;
          entry.outputPath = target;
          entry.artFiles = [];
          for (const a of art) {
            const ext = await artExt(a.file);
            if (!ext) continue;
            try {
              await fs.copyFile(a.file.path, path.join(dir, `${a.kind}.${ext}`), fsConstants.COPYFILE_EXCL);
              entry.artFiles.push(`${a.kind}.${ext}`);
            } catch (err) {
              console.error(err);
            }
          }
          if (nfoFile) {
            const nfoName = `${fileTitle}.nfo`;
            try {
              await fs.copyFile(nfoFile.path, path.join(dir, nfoName), fsConstants.COPYFILE_EXCL);
              entry.artFiles.push(nfoName);
            } catch (err) {
              console.error(err);
            }
          }
        } catch (err) {
          console.error(err);
          outputError = `Could not write to the output folder: ${err.code || err.message}`;
        }
      }
    }
    entry.destination = entry.outputPath ? 'folder' : 'browser';
    if (outputError) entry.outputError = outputError;
    await exportsIndex.mutate((list) => { list.push(entry); });
    res.status(201).json({ export: publicExport(entry), outputError });
  } catch (err) {
    console.error(err);
    await removeQuietly(file.path);
    res.status(500).json({ error: 'Could not save export.' });
  } finally {
    for (const a of art) await removeQuietly(a.file.path);
    await removeQuietly(nfoFile?.path);
  }
});

app.get('/api/exports', async (_req, res) => {
  const list = await exportsIndex.read();
  list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({ exports: list.map(publicExport) });
});

app.get('/api/exports/:id/file', async (req, res) => {
  const { id } = req.params;
  if (!ID_RE.test(id)) { res.status(404).end(); return; }
  const e = (await exportsIndex.read()).find((x) => x.id === id);
  if (!e) { res.status(404).end(); return; }
  const fileName = `${exportFileTitle(e)}.mp4`;
  res.setHeader('Content-Type', 'video/mp4');
  if (req.query.download != null) {
    res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  }
  res.sendFile(path.join(exportsFilesDir, `${e.id}.mp4`), (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

app.delete('/api/exports/:id', async (req, res) => {
  const { id } = req.params;
  if (!ID_RE.test(id)) { res.status(404).json({ error: 'Not found.' }); return; }
  const removed = await exportsIndex.mutate((list) => {
    const i = list.findIndex((x) => x.id === id);
    return i >= 0 ? list.splice(i, 1)[0] : null;
  });
  if (!removed) { res.status(404).json({ error: 'Not found.' }); return; }
  await removeQuietly(path.join(exportsFilesDir, `${removed.id}.mp4`));
  res.json({ ok: true });
});

// Fonts used to live in DATA_DIR/fonts; move them into the library with the same ids so
// existing drafts' "ahoy-font-<id>" stacks keep resolving.
async function migrateLegacyFonts() {
  const legacyDir = path.join(dataDir, 'fonts');
  const legacyIndexPath = path.join(legacyDir, 'index.json');
  let legacy;
  try {
    legacy = JSON.parse(await fs.readFile(legacyIndexPath, 'utf8'));
  } catch {
    return;
  }
  if (!Array.isArray(legacy)) return;
  await fs.mkdir(libraryFilesDir, { recursive: true });
  await libraryIndex.mutate(async (list) => {
    for (const f of legacy) {
      if (!f?.id || list.some((a) => a.id === f.id)) continue;
      try {
        await fs.rename(path.join(legacyDir, `${f.id}.${f.format}`), path.join(libraryFilesDir, `${f.id}.${f.format}`));
        list.push({
          id: f.id,
          kind: 'font',
          name: f.name || 'Font',
          ext: f.format,
          mime: MIME_BY_EXT[f.format] || 'application/octet-stream',
          size: f.size,
          createdAt: f.createdAt || new Date().toISOString(),
        });
      } catch (err) {
        console.warn(`[Ahoy] could not migrate font ${f.id}:`, err.message);
      }
    }
  });
  await fs.rename(legacyIndexPath, `${legacyIndexPath}.migrated`).catch(() => {});
  console.log(`[Ahoy] migrated ${legacy.length} font(s) into the library`);
}

await migrateLegacyFonts();
await fs.rm(uploadTmpDir, { recursive: true, force: true }).catch(() => {});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use(express.static(publicDir));

app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

const port = Number(process.env.PORT || 80);
app.listen(port, '0.0.0.0', () => {
  console.log(`[Ahoy] listening on :${port}`);
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[Ahoy] Port ${port} is already in use. Stop whatever is using it, or start Ahoy with another PORT (for example PORT=1236).`);
  } else if (err.code === 'EACCES') {
    console.error(`[Ahoy] Not allowed to use port ${port}. Ports below 1024 need admin rights; start Ahoy with PORT=1234.`);
  } else {
    throw err;
  }
  process.exit(1);
});

function extFromName(name) {
  const m = (name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : 'bin';
}
