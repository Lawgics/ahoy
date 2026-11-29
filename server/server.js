import express from 'express';
import multer from 'multer';
import { spawn } from 'child_process';
import fs from 'fs/promises';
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
      '-pix_fmt', 'yuv420p',
      ...(audioPath ? ['-c:a', 'aac'] : ['-an']),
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
const fontsDir = path.join(dataDir, 'fonts');
const fontsIndexPath = path.join(fontsDir, 'index.json');
const MAX_FONT_BYTES = 10 * 1024 * 1024;
const FONT_TYPES = {
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
};
const fontUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FONT_BYTES },
});

function sniffFontFormat(buf) {
  if (!buf || buf.length < 4) return null;
  const sig = buf.subarray(0, 4);
  const tag = sig.toString('latin1');
  if (tag === 'wOFF') return 'woff';
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'OTTO') return 'otf';
  if (tag === 'true' || sig.readUInt32BE(0) === 0x00010000) return 'ttf';
  return null;
}

async function readFontsIndex() {
  try {
    const list = JSON.parse(await fs.readFile(fontsIndexPath, 'utf8'));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function writeFontsIndex(list) {
  await fs.mkdir(fontsDir, { recursive: true });
  const tmp = `${fontsIndexPath}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(list, null, 2));
  await fs.rename(tmp, fontsIndexPath);
}

// Serializes index read-modify-write so concurrent uploads/deletes don't drop entries.
let fontsIndexLock = Promise.resolve();
function withFontsIndex(fn) {
  const run = fontsIndexLock.then(fn, fn);
  fontsIndexLock = run.catch(() => {});
  return run;
}

function publicFont(f) {
  return {
    id: f.id,
    name: f.name,
    format: f.format,
    size: f.size,
    createdAt: f.createdAt,
    url: `/api/fonts/${f.id}/file`,
  };
}

app.get('/api/fonts', async (_req, res) => {
  const list = await readFontsIndex();
  res.json({ fonts: list.map(publicFont) });
});

app.post('/api/fonts', (req, res, next) => {
  fontUpload.single('font')(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Font is larger than 10 MB.' });
      return;
    }
    if (err) { next(err); return; }
    next();
  });
}, async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Missing font file.' });
    return;
  }
  const format = sniffFontFormat(file.buffer);
  if (!format) {
    res.status(415).json({ error: 'Not a TTF, OTF, WOFF, or WOFF2 font.' });
    return;
  }
  const rawName = String(req.body?.name || file.originalname || 'Font')
    .replace(/\.(ttf|otf|woff2?)$/i, '')
    .replace(/[\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 80) || 'Font';

  try {
    const entry = await withFontsIndex(async () => {
      const id = randomUUID();
      await fs.mkdir(fontsDir, { recursive: true });
      await fs.writeFile(path.join(fontsDir, `${id}.${format}`), file.buffer);
      const item = {
        id,
        name: rawName,
        format,
        size: file.size,
        createdAt: new Date().toISOString(),
      };
      const list = await readFontsIndex();
      list.push(item);
      await writeFontsIndex(list);
      return item;
    });
    res.status(201).json({ font: publicFont(entry) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save font.' });
  }
});

const FONT_ID_RE = /^[0-9a-f-]{36}$/;

app.get('/api/fonts/:id/file', async (req, res) => {
  const { id } = req.params;
  if (!FONT_ID_RE.test(id)) { res.status(404).end(); return; }
  const font = (await readFontsIndex()).find((f) => f.id === id);
  if (!font) { res.status(404).end(); return; }
  res.setHeader('Content-Type', FONT_TYPES[font.format] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(path.join(fontsDir, `${font.id}.${font.format}`), (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

app.delete('/api/fonts/:id', async (req, res) => {
  const { id } = req.params;
  if (!FONT_ID_RE.test(id)) { res.status(404).json({ error: 'Not found.' }); return; }
  try {
    const removed = await withFontsIndex(async () => {
      const list = await readFontsIndex();
      const font = list.find((f) => f.id === id);
      if (!font) return false;
      await writeFontsIndex(list.filter((f) => f.id !== id));
      await fs.rm(path.join(fontsDir, `${font.id}.${font.format}`), { force: true });
      return true;
    });
    if (!removed) { res.status(404).json({ error: 'Not found.' }); return; }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not delete font.' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use(express.static(publicDir));

app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

const port = Number(process.env.PORT || 80);
app.listen(port, '0.0.0.0', () => {
  console.log(`[ahoy] listening on :${port}`);
});

function extFromName(name) {
  const m = (name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : 'bin';
}
