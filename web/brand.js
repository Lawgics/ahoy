// Brand data helpers: defaults, palette extraction from a logo, and color roles.

export const DEFAULT_COLLECTION_TITLE = 'Welcome to {server}';
export const DEFAULT_SIGN_OFF_NAME = 'Captain Petra';
export const DEFAULT_COLORS = { background: '#000000', text: '#ffffff', accent: '#ffffff' };

export function emptyBrand() {
  return {
    serverName: '',
    collectionTitle: DEFAULT_COLLECTION_TITLE,
    logo: null,
    palette: [],
    colors: { ...DEFAULT_COLORS },
    colorsCustom: false,
    fontFamily: '',
    signOffName: '',
  };
}

// Brands saved before "Sign-off name" had an owner name and a sign-off tag; the tag is what
// Load example showed, so it wins.
export function normalizeBrand(raw) {
  const b = { ...emptyBrand(), ...(raw || {}) };
  if (raw && raw.signOffName == null) b.signOffName = String(raw.signOffTag || raw.ownerName || '').trim();
  delete b.ownerName;
  delete b.signOff;
  delete b.signOffTag;
  // Older versions filled in the example sign-off and mascot; those mean "not set".
  if (String(b.signOffName || '').trim() === DEFAULT_SIGN_OFF_NAME) b.signOffName = '';
  if (isLegacyExampleLogo(b.logo)) b.logo = null;
  b.colors = { ...DEFAULT_COLORS, ...(raw?.colors || {}) };
  b.palette = Array.isArray(raw?.palette) ? raw.palette.slice(0, 8) : [];
  if (!b.collectionTitle) b.collectionTitle = DEFAULT_COLLECTION_TITLE;
  return b;
}

export const BUILTIN_MASCOT_ID = 'builtin-petra';

function isLegacyExampleLogo(logo) {
  if (!logo || logo.assetId === BUILTIN_MASCOT_ID) return false;
  return !logo.assetId || /(^|[^a-z])(example-)?pirate-dog(\.png)?$/i.test(String(logo.name || ''));
}

export function resolveCollectionTitle(template, serverName) {
  const name = (serverName || '').trim() || 'your server';
  return (template || DEFAULT_COLLECTION_TITLE).replace(/\{server\}/gi, name);
}

const toHex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(a, b) {
  const la = luminance(hexToRgb(a));
  const lb = luminance(hexToRgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function saturation([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function medianCut(pixels, depth) {
  if (depth === 0 || pixels.length < 2) return [pixels];
  const ranges = [0, 1, 2].map((i) => {
    let lo = 255;
    let hi = 0;
    for (const p of pixels) {
      if (p[i] < lo) lo = p[i];
      if (p[i] > hi) hi = p[i];
    }
    return hi - lo;
  });
  const ch = ranges.indexOf(Math.max(...ranges));
  pixels.sort((a, b) => a[ch] - b[ch]);
  const mid = pixels.length >> 1;
  return [...medianCut(pixels.slice(0, mid), depth - 1), ...medianCut(pixels.slice(mid), depth - 1)];
}

// Returns up to `count` distinct colors, most common first. Transparent pixels are ignored.
export function extractPalette(img, count = 6) {
  const size = 72;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return [];
  const scale = Math.min(1, size / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, c.width, c.height);
  const data = cx.getImageData(0, 0, c.width, c.height).data;
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (!pixels.length) return [];
  const boxes = medianCut(pixels, 4)
    .filter((b) => b.length)
    .map((b) => {
      const sum = b.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]);
      return { rgb: sum.map((v) => v / b.length), n: b.length };
    })
    .sort((a, b) => b.n - a.n);
  const picked = [];
  for (const box of boxes) {
    const close = picked.some((p) => Math.hypot(p.rgb[0] - box.rgb[0], p.rgb[1] - box.rgb[1], p.rgb[2] - box.rgb[2]) < 40);
    if (close) continue;
    picked.push(box);
    if (picked.length >= count) break;
  }
  return picked.map((p) => toHex(...p.rgb));
}

function darken(hex, targetLum) {
  const rgb = hexToRgb(hex);
  let k = 1;
  for (let i = 0; i < 20 && luminance(rgb.map((v) => v * k)) > targetLum; i++) k *= 0.8;
  return toHex(...rgb.map((v) => v * k));
}

// Bumps read best as light text on a dark field, so the background is the darkest
// logo color (pushed darker if needed), text is the most readable color against it,
// and the accent is the most saturated color left.
export function rolesFromPalette(palette) {
  if (!palette?.length) return { ...DEFAULT_COLORS };
  const byLum = [...palette].sort((a, b) => luminance(hexToRgb(a)) - luminance(hexToRgb(b)));
  let background = byLum[0];
  if (luminance(hexToRgb(background)) > 0.05) background = darken(background, 0.05);
  const textCandidates = [...palette, '#ffffff'];
  let text = textCandidates
    .map((c) => ({ c, r: contrastRatio(c, background) }))
    .filter((x) => x.r >= 7)
    .sort((a, b) => luminance(hexToRgb(b.c)) - luminance(hexToRgb(a.c)))[0]?.c || '#ffffff';
  if (contrastRatio(text, background) < 4.5) text = '#ffffff';
  const accent = palette
    .filter((c) => c !== text && contrastRatio(c, background) >= 3)
    .sort((a, b) => saturation(hexToRgb(b)) - saturation(hexToRgb(a)))[0] || text;
  return { background, text, accent };
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the image.'));
    img.src = url;
  });
}
