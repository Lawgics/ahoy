// Bump artwork: the poster (2:3) Plex shows for a bump, drawn from the brand (logo, title, sign-off,
// accent) unless the owner replaces it with their own file. The Brand illustration draws its example
// posters with the same function, so the two always match.
import * as storage from './storage.js';

export const ART_SIZES = {
  poster: { width: 1000, height: 1500 },
};
export const ACCENTS = ['outline', 'band', 'none'];
export const DEFAULT_ACCENT = 'outline';
const KEPT_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png' };

const imageCache = new Map();
function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (!imageCache.has(url)) {
    imageCache.set(url, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { imageCache.delete(url); resolve(null); };
      img.src = url;
    }));
  }
  return imageCache.get(url);
}

const BITMAP_OPTS = { resizeQuality: 'high', premultiplyAlpha: 'premultiply', colorSpaceConversion: 'default' };

async function resolveLogoBlob(logoUrl, logoAssetId) {
  if (logoAssetId) {
    try { return await storage.getAssetBlob(logoAssetId); } catch { /* fall through */ }
  }
  if (!logoUrl) return null;
  try {
    const res = await fetch(logoUrl);
    if (res.ok) return await res.blob();
  } catch { /* ignore */ }
  return null;
}

async function decodeLogoImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('logo decode'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function rasterLogoToCanvas(img, rw, rh) {
  const c = document.createElement('canvas');
  c.width = rw;
  c.height = rh;
  const cx = c.getContext('2d');
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, 0, 0, rw, rh);
  try { return await createImageBitmap(c); } catch { return c; }
}

// Rasterize the Library file at the pixel size of the logo slot (high-quality downscale when needed).
async function loadLogoBitmap({ logoUrl, logoAssetId }, fitW, fitH) {
  const blob = await resolveLogoBlob(logoUrl, logoAssetId);
  if (!blob) return null;
  const tw = Math.max(1, Math.ceil(fitW));
  const th = Math.max(1, Math.ceil(fitH));
  const type = String(blob.type || '').toLowerCase();
  const isSvg = type === 'image/svg+xml' || /\.svg(\?|$)/i.test(logoUrl || '');
  let img;
  try { img = await decodeLogoImage(blob); } catch { return null; }
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) return null;
  const scale = Math.min(tw / sw, th / sh);
  const rw = Math.max(1, Math.ceil(sw * scale));
  const rh = Math.max(1, Math.ceil(sh * scale));
  // <img> + drawImage() on the main canvas kept a small decoded bitmap (esp. SVG); rasterize at slot pixels first.
  if (isSvg || rw < sw || rh < sh) return rasterLogoToCanvas(img, rw, rh);
  if (!isSvg) {
    try {
      return await createImageBitmap(blob, { ...BITMAP_OPTS, resizeWidth: rw, resizeHeight: rh });
    } catch { /* fall through */ }
  }
  return rasterLogoToCanvas(img, rw, rh);
}

function luminance(hex) {
  const n = parseInt(String(hex || '#000000').slice(1), 16);
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [''];
}

// Largest size (down to `min`) at which the text wraps into `maxLines` lines no wider than `maxWidth`
// and no taller than `maxHeight`.
function fitText(ctx, text, { family, weight, start, min, maxWidth, maxHeight, maxLines, lineHeight }) {
  for (let size = start; size >= min; size -= Math.max(1, Math.round(size * 0.04))) {
    ctx.font = `${weight} ${size}px ${family}`;
    const lines = wrapLines(ctx, text, maxWidth);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= maxLines && widest <= maxWidth && lines.length * size * lineHeight <= maxHeight) return { size, lines };
  }
  ctx.font = `${weight} ${min}px ${family}`;
  return { size: min, lines: wrapLines(ctx, text, maxWidth).slice(0, maxLines) };
}

// Pixel width for a poster canvas: match how large it is on screen (× devicePixelRatio) so the logo
// is not rasterized at the old fixed 300px and then stretched by CSS or zoom.
export function posterRenderWidth(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cssW = canvas.getBoundingClientRect().width || canvas.clientWidth;
  if (cssW >= 2) return Math.round(cssW * dpr);
  return Math.round(120 * dpr);
}

// Draws one generated image and returns what it drew (for the preview's tests and tooltips).
// `width` draws a smaller copy with the same proportions.
export async function drawArt(canvas, kind, { title, signOff, logoUrl, logoAssetId, accent, colors, fontFamily, width, logoDom = false }) {
  const full = ART_SIZES[kind];
  const W = width ? Math.round(width) : full.width;
  const H = Math.round(W * (full.height / full.width));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const family = fontFamily || 'Helvetica Neue, Arial, sans-serif';
  try { await document.fonts.load(`700 80px ${family}`); } catch {}
  const isPoster = kind === 'poster';
  const short = Math.min(W, H);

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, W, H);

  const bandH = Math.round(H * (isPoster ? 0.1 : 0.12));
  if (accent === 'band') {
    ctx.fillStyle = colors.accent;
    ctx.fillRect(0, H - bandH, W, bandH);
  } else if (accent === 'outline') {
    const lw = Math.max(2, Math.round(short * 0.014));
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = lw;
    ctx.strokeRect(lw / 2, lw / 2, W - lw, H - lw);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineHeight = 1.15;
  const fit = fitText(ctx, title, {
    family, weight: 700, lineHeight,
    start: Math.round(short * (isPoster ? 0.13 : 0.14)),
    min: Math.round(short * 0.04),
    maxWidth: W * (isPoster ? 0.84 : 0.72),
    maxHeight: H * (isPoster ? 0.32 : 0.34),
    maxLines: 4,
  });
  const blockH = fit.lines.length * fit.size * lineHeight;
  const titleTop = H / 2 - blockH / 2;
  ctx.fillStyle = colors.text;
  ctx.font = `700 ${fit.size}px ${family}`;
  fit.lines.forEach((line, i) => ctx.fillText(line, W / 2, titleTop + fit.size * lineHeight * (i + 0.5)));

  let logoBox = null;
  let logoRect = null;
  if (logoUrl || logoAssetId) {
    const gap = H * 0.035;
    const top = H * (isPoster ? 0.07 : 0.06);
    const maxH = Math.max(0, titleTop - gap - top);
    const maxW = W * (isPoster ? 0.6 : 0.4);
    if (maxW > 0 && maxH > 0) {
      if (logoDom) {
        logoRect = {
          left: (W - maxW) / (2 * W),
          top: top / H,
          width: maxW / W,
          height: maxH / H,
        };
      } else {
        const logoBmp = await loadLogoBitmap({ logoUrl, logoAssetId }, maxW, maxH);
        if (logoBmp) {
          const sw = logoBmp.width;
          const sh = logoBmp.height;
          const scale = Math.min(maxW / sw, maxH / sh);
          if (scale > 0) {
            const w = sw * scale;
            const h = sh * scale;
            logoBox = { x: (W - w) / 2, y: titleTop - gap - h, w, h };
            ctx.drawImage(logoBmp, 0, 0, sw, sh, logoBox.x, logoBox.y, w, h);
          }
          logoBmp.close?.();
        }
      }
    }
  }

  if (signOff) {
    const onBand = accent === 'band';
    const sign = fitText(ctx, signOff, {
      family, weight: 600, lineHeight: 1,
      start: Math.round(short * (isPoster ? 0.05 : 0.05)),
      min: Math.round(short * 0.02),
      maxWidth: W * 0.8, maxHeight: bandH * 0.7, maxLines: 1,
    });
    ctx.font = `600 ${sign.size}px ${family}`;
    ctx.fillStyle = onBand ? (luminance(colors.accent) > 0.4 ? '#000000' : '#ffffff') : colors.text;
    ctx.fillText(sign.lines[0], W / 2, H - bandH / 2);
  }

  const layout = {
    kind, title, logo: !!(logoBox || logoRect), signOff: signOff || '', accent, colors, fontFamily: family,
    width: W, height: H, titleCenterY: Math.round(titleTop + blockH / 2),
    ...(logoRect ? { logoRect } : {}),
  };
  canvas.dataset.layout = JSON.stringify(layout);
  return layout;
}

// ---- zip (stored, no compression: the video and JPEGs are already compressed) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function makeZip(files) {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(local, name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, dosTime, true);
    cd.setUint16(14, dosDate, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(cd, name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, p) => n + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Plex movie local metadata: https://support.plex.tv/articles/naming-and-organizing-files/
export function buildMovieNfo({ title, year, plot }) {
  const y = Number(year) || new Date().getFullYear();
  const lines = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<movie>',
    `  <title>${escapeXml(title)}</title>`,
    `  <year>${y}</year>`,
  ];
  const body = (plot || '').trim();
  if (body) lines.push(`  <plot>${escapeXml(body)}</plot>`);
  lines.push('</movie>');
  return lines.join('\n');
}

// ---- Plex tab (poster + summary) ----

export function initArtworkUi(deps) {
  const $ = (s) => document.querySelector(s);
  const summaryEl = () => document.getElementById('artSummary');
  const els = {
    accent: $('#artAccent'),
    title: $('#artTitle'),
    frames: { poster: $('#artFramePoster') },
    canvases: { poster: $('#artCanvasPoster') },
    imgs: { poster: $('#artImgPoster') },
    status: { poster: $('#artStatusPoster') },
    replace: { poster: $('#btnArtReplacePoster') },
    clear: { poster: $('#btnArtClearPoster') },
  };
  const KINDS = Object.keys(ART_SIZES);
  const LABEL = { poster: 'poster' };
  let state = defaults();
  let renderTimer = null;

  function defaults() {
    return { accent: DEFAULT_ACCENT, title: '', summary: '', replaced: { poster: null } };
  }

  function syncSummaryPlaceholder() {
    const el = summaryEl();
    if (!el) return;
    const name = (deps.getBrand()?.serverName || '').trim() || 'your server';
    el.placeholder = `How to request something on ${name}.`;
  }

  function bindSummaryInput() {
    const el = summaryEl();
    if (!el || el.dataset.artBound) return;
    el.dataset.artBound = '1';
    const onSummaryInput = () => {
      state.summary = el.value;
      changed();
    };
    el.addEventListener('input', onSummaryInput);
    el.addEventListener('change', onSummaryInput);
  }

  function artTitle() {
    return state.title.trim() || deps.getBumpTitle();
  }

  function source() {
    const brand = deps.getBrand();
    const style = deps.getStyle();
    return {
      title: artTitle(),
      signOff: (brand?.signOffName || '').trim(),
      logoUrl: brand?.logo && brand.logoUrl ? brand.logoUrl : null,
      logoAssetId: brand?.logo?.assetId || null,
      accent: state.accent,
      colors: { background: style.background, text: style.text, accent: brand?.colors?.accent || style.text },
      fontFamily: style.fontFamily,
    };
  }

  async function render() {
    renderTimer = null;
    els.title.placeholder = deps.getBumpTitle();
    syncSummaryPlaceholder();
    const src = source();
    for (const kind of KINDS) {
      const rep = state.replaced[kind];
      els.imgs[kind].hidden = !rep;
      els.canvases[kind].hidden = !!rep;
      els.clear[kind].hidden = !rep;
      els.replace[kind].textContent = rep ? 'Replace again' : 'Replace image';
      els.frames[kind].classList.toggle('artFrame-replaced', !!rep);
      if (rep) {
        if (els.imgs[kind].getAttribute('src') !== rep.url) els.imgs[kind].src = rep.url;
        els.status[kind].textContent = `Your image: ${rep.name}`;
      } else {
        els.status[kind].textContent = 'Generated from your bump and brand';
        await drawArt(els.canvases[kind], kind, src);
      }
    }
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 120);
  }

  function changed() {
    scheduleRender();
    deps.onChange();
  }

  els.accent.addEventListener('change', () => {
    state.accent = ACCENTS.includes(els.accent.value) ? els.accent.value : DEFAULT_ACCENT;
    changed();
  });
  els.title.addEventListener('input', () => {
    state.title = els.title.value;
    changed();
  });
  for (const kind of KINDS) {
    els.replace[kind].addEventListener('click', async () => {
      const media = await deps.chooseImage(els.replace[kind], `Choose a ${LABEL[kind]} image`);
      if (!media) return;
      const prev = state.replaced[kind];
      if (prev?.ownedUrl) URL.revokeObjectURL(prev.url);
      state.replaced[kind] = { assetId: media.assetId, name: media.name, ext: media.ext, url: media.url, ownedUrl: media.ownedUrl };
      changed();
    });
    els.clear[kind].addEventListener('click', () => {
      const prev = state.replaced[kind];
      if (prev?.ownedUrl) URL.revokeObjectURL(prev.url);
      state.replaced[kind] = null;
      changed();
    });
  }

  function syncControls() {
    els.accent.value = state.accent;
    els.title.value = state.title;
    const sum = summaryEl();
    if (sum) sum.value = state.summary;
    syncSummaryPlaceholder();
    bindSummaryInput();
  }

  // Replacements that live only in this session (the Library upload failed) aren't saved.
  function serialize() {
    const keep = (r) => (r?.assetId ? { assetId: r.assetId, name: r.name, ext: r.ext } : null);
    return {
      accent: state.accent,
      title: state.title,
      summary: state.summary,
      poster: keep(state.replaced.poster),
    };
  }

  async function restore(data) {
    for (const r of Object.values(state.replaced)) if (r?.ownedUrl) URL.revokeObjectURL(r.url);
    state = defaults();
    if (data && typeof data === 'object') {
      if (ACCENTS.includes(data.accent)) state.accent = data.accent;
      state.title = typeof data.title === 'string' ? data.title.slice(0, 120) : '';
      state.summary = typeof data.summary === 'string' ? data.summary.slice(0, 500) : '';
      for (const kind of KINDS) {
        const r = data[kind];
        if (!r?.assetId) continue;
        const url = await storage.resolveAssetUrl(r.assetId).catch(() => null);
        if (url) state.replaced[kind] = { assetId: r.assetId, name: r.name || LABEL[kind], ext: r.ext, url, ownedUrl: false };
      }
    }
    syncControls();
    scheduleRender();
  }

  async function replacementFile(kind) {
    const rep = state.replaced[kind];
    let blob = null;
    if (rep.assetId) blob = await storage.getAssetBlob(rep.assetId).catch(() => null);
    if (!blob) blob = await (await fetch(rep.url)).blob();
    const ext = KEPT_TYPES[String(blob.type).toLowerCase()];
    if (ext) return { blob, ext };
    // Plex only reads JPEG and PNG artwork; anything else is converted, at its own size.
    const img = await loadImage(rep.url);
    if (!img) throw new Error(`Could not read ${rep.name}.`);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    return { blob: await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)), ext: 'jpg' };
  }

  // Files for the export: { poster: { blob, ext }, nfo?: { blob, ext } }.
  async function exportFiles() {
    const out = {};
    const src = source();
    for (const kind of KINDS) {
      if (state.replaced[kind]) {
        out[kind] = await replacementFile(kind);
      } else {
        const c = document.createElement('canvas');
        await drawArt(c, kind, src);
        out[kind] = { blob: await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)), ext: 'jpg' };
      }
    }
    const plot = state.summary.trim();
    if (plot && deps.getExportMeta) {
      const { title, year } = deps.getExportMeta();
      const xml = buildMovieNfo({ title, year, plot });
      out.nfo = { blob: new Blob([xml], { type: 'application/xml' }), ext: 'nfo' };
    }
    return out;
  }

  function reset() {
    restore(null);
  }

  syncControls();
  bindSummaryInput();
  return { render: scheduleRender, serialize, restore, reset, exportFiles, hasReplacement: () => !!state.replaced.poster };
}
