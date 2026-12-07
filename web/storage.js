// Storage for the library (images, video, audio, fonts), templates, exports and the draft.
// Uses the Ahoy server when one answers and its Storage Mode is "server", otherwise IndexedDB
// in this browser. The draft always stays in this browser.

import { BUILTIN_MASCOT_ID } from './brand.js';

const DB_NAME = 'ahoy-draft-db';
const DB_VERSION = 4;
const DRAFT_STORE = 'draft';
const DRAFT_KEY = 'ahoy-draft-v1';
const TEMPLATE_STORE = 'templates';
const LEGACY_FONT_STORE = 'fonts';
const LIBRARY_STORE = 'library';
const EXPORT_STORE = 'exports';

export const ASSET_KINDS = ['image', 'video', 'audio', 'font'];
export const MAX_FONT_BYTES = 10 * 1024 * 1024;

const KIND_EXTS = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg'],
  video: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'],
  audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'weba'],
};
const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  bmp: 'image/bmp', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v',
  mkv: 'video/x-matroska', ogv: 'video/ogg',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg',
  oga: 'audio/ogg', opus: 'audio/opus', flac: 'audio/flac', weba: 'audio/webm',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
};
const EXT_BY_MIME = Object.fromEntries(Object.entries(MIME_BY_EXT).map(([ext, mime]) => [mime, ext]));

export class StorageError extends Error {
  constructor(message, status = 0, body = null) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

let backend = null; // 'server' | 'browser'
let serverFound = false;
const objectUrls = new Map();

// Read-only files that ship with Ahoy and show in every Library.
const BUILTIN_ASSETS = [{
  id: BUILTIN_MASCOT_ID,
  kind: 'image',
  name: 'Captain Petra (example mascot)',
  ext: 'png',
  mime: 'image/png',
  size: 927694,
  createdAt: '2000-01-01T00:00:00.000Z',
  url: './assets/example-pirate-dog.png',
  builtIn: true,
}];
const builtinAsset = (id) => BUILTIN_ASSETS.find((a) => a.id === id) || null;

export function isBuiltinAsset(id) {
  return !!builtinAsset(id);
}

export function getBackend() {
  return backend;
}

export function isServer() {
  return backend === 'server';
}

// True when an Ahoy server answered, whichever Storage Mode it is set to.
export function hasServer() {
  return serverFound;
}

export async function detectBackend() {
  if (backend) return backend;
  let mode = 'browser';
  try {
    const res = await fetch('/api/settings', { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const { settings } = await res.json();
      serverFound = true;
      mode = settings?.storageMode === 'browser' ? 'browser' : 'server';
    }
  } catch { /* no server */ }
  backend = mode;
  return backend;
}

// ---- helpers ----

export function makeId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function extFromName(name) {
  const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? m[1] : '';
}

function baseName(name) {
  return String(name || '').replace(/\.[a-z0-9]{1,5}$/i, '');
}

function cleanName(raw, fallback) {
  return String(raw || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120) || fallback;
}

function sniffFontFormat(bytes) {
  if (!bytes || bytes.length < 4) return null;
  const tag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (tag === 'wOFF') return 'woff';
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'OTTO') return 'otf';
  if (tag === 'true' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) return 'ttf';
  return null;
}

async function detectAsset(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const fontFormat = sniffFontFormat(head);
  if (fontFormat) return { kind: 'font', ext: fontFormat };
  const ext = extFromName(file.name);
  for (const [kind, exts] of Object.entries(KIND_EXTS)) {
    if (exts.includes(ext)) return { kind, ext: ext === 'jpeg' ? 'jpg' : ext };
  }
  const mime = String(file.type || '').toLowerCase();
  const kind = ['image', 'video', 'audio'].find((k) => mime.startsWith(`${k}/`));
  if (kind && EXT_BY_MIME[mime]) return { kind, ext: EXT_BY_MIME[mime] };
  return null;
}

export function guessKindFromFile(file) {
  const ext = extFromName(file?.name);
  if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) return 'font';
  for (const [kind, exts] of Object.entries(KIND_EXTS)) if (exts.includes(ext)) return kind;
  const mime = String(file?.type || '');
  return ['image', 'video', 'audio'].find((k) => mime.startsWith(`${k}/`)) || null;
}

async function readApiError(res, fallback) {
  try {
    const j = await res.json();
    if (j?.error) return j.error;
  } catch { /* non-JSON body */ }
  return fallback;
}

async function api(url, { method = 'GET', json, body } = {}) {
  const init = { method, headers: { Accept: 'application/json' } };
  if (json !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  } else if (body) {
    init.body = body;
  }
  const res = await fetch(url, init);
  let data = null;
  try { data = await res.clone().json(); } catch { /* empty */ }
  if (!res.ok) {
    throw new StorageError(data?.error || await readApiError(res, `Request failed (${res.status})`), res.status, data);
  }
  return data;
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

// ---- IndexedDB ----

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      const tx = e.target.transaction;
      for (const name of [DRAFT_STORE, TEMPLATE_STORE, LIBRARY_STORE, EXPORT_STORE]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
      // v3 kept uploaded fonts in their own store; fold them into the library with the same ids.
      if (db.objectStoreNames.contains(LEGACY_FONT_STORE)) {
        const fonts = tx.objectStore(LEGACY_FONT_STORE);
        const lib = tx.objectStore(LIBRARY_STORE);
        fonts.getAll().onsuccess = (ev) => {
          for (const f of ev.target.result || []) {
            if (!f?.id || !f.data) continue;
            lib.put({
              id: f.id,
              kind: 'font',
              name: f.name || 'Font',
              ext: f.format,
              mime: MIME_BY_EXT[f.format] || 'application/octet-stream',
              size: f.size ?? f.data.size,
              createdAt: f.createdAt || new Date().toISOString(),
              data: f.data,
            }, f.id);
          }
          db.deleteObjectStore(LEGACY_FONT_STORE);
        };
      }
    };
  });
}

async function idb(storeName, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const req = fn(store);
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB transaction aborted')); };
  });
}

// ---- draft ----

export async function getDraft() {
  return idb(DRAFT_STORE, 'readonly', (s) => s.get(DRAFT_KEY));
}

export async function setDraft(value) {
  return idb(DRAFT_STORE, 'readwrite', (s) => s.put(value, DRAFT_KEY));
}

export async function removeDraft() {
  return idb(DRAFT_STORE, 'readwrite', (s) => s.delete(DRAFT_KEY));
}

// ---- library ----

function browserObjectUrl(entry) {
  if (!entry?.data) return null;
  let url = objectUrls.get(entry.id);
  if (!url) {
    url = URL.createObjectURL(entry.data);
    objectUrls.set(entry.id, url);
  }
  return url;
}

function publicBrowserAsset(entry) {
  const { data, ...meta } = entry;
  return { ...meta, url: browserObjectUrl(entry) };
}

function sortAssets(list) {
  return list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function listAssets(kinds = []) {
  const want = Array.isArray(kinds) ? kinds : [kinds];
  const builtins = BUILTIN_ASSETS.filter((a) => !want.length || want.includes(a.kind)).map((a) => ({ ...a }));
  if (isServer()) {
    const q = want.length ? `?kind=${encodeURIComponent(want.join(','))}` : '';
    const { assets } = await api(`/api/library${q}`);
    return [...sortAssets(assets || []), ...builtins];
  }
  const all = (await idb(LIBRARY_STORE, 'readonly', (s) => s.getAll())) || [];
  return [...sortAssets(all.filter((a) => !want.length || want.includes(a.kind)).map(publicBrowserAsset)), ...builtins];
}

export async function getAsset(id) {
  if (!id) return null;
  if (builtinAsset(id)) return { ...builtinAsset(id) };
  if (isServer()) {
    const list = await listAssets();
    return list.find((a) => a.id === id) || null;
  }
  const entry = await idb(LIBRARY_STORE, 'readonly', (s) => s.get(id));
  return entry ? publicBrowserAsset(entry) : null;
}

// Resolves a usable URL for an asset, or null when it no longer exists.
export async function resolveAssetUrl(id) {
  if (!id) return null;
  if (builtinAsset(id)) return builtinAsset(id).url;
  if (isServer()) {
    const res = await fetch(`/api/library/${encodeURIComponent(id)}/file`, { method: 'HEAD' }).catch(() => null);
    return res?.ok ? `/api/library/${id}/file` : null;
  }
  if (objectUrls.has(id)) return objectUrls.get(id);
  const entry = await idb(LIBRARY_STORE, 'readonly', (s) => s.get(id));
  return entry ? browserObjectUrl(entry) : null;
}

export async function getAssetBlob(id) {
  if (builtinAsset(id)) {
    const res = await fetch(builtinAsset(id).url);
    if (!res.ok) throw new StorageError('Library file not found.', res.status);
    return res.blob();
  }
  if (isServer()) {
    const res = await fetch(`/api/library/${encodeURIComponent(id)}/file`);
    if (!res.ok) throw new StorageError('Library file not found.', res.status);
    return res.blob();
  }
  const entry = await idb(LIBRARY_STORE, 'readonly', (s) => s.get(id));
  if (!entry) throw new StorageError('Library file not found.', 404);
  return entry.data;
}

export async function uploadAssets(files) {
  const list = [...files];
  if (!list.length) return { assets: [], errors: [] };
  if (isServer()) {
    const fd = new FormData();
    for (const f of list) fd.append('files', f, f.name || 'file');
    const res = await fetch('/api/library', { method: 'POST', body: fd });
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON */ }
    if (!data) throw new StorageError(`Upload failed (${res.status})`, res.status);
    if (!res.ok && !data.assets) throw new StorageError(data.error || `Upload failed (${res.status})`, res.status);
    return { assets: data.assets || [], errors: data.errors || [] };
  }
  const assets = [];
  const errors = [];
  for (const file of list) {
    try {
      const detected = await detectAsset(file);
      if (!detected) { errors.push({ name: file.name, error: 'Unsupported file type.' }); continue; }
      if (detected.kind === 'font' && file.size > MAX_FONT_BYTES) {
        errors.push({ name: file.name, error: 'Font is larger than 10 MB.' });
        continue;
      }
      const mime = MIME_BY_EXT[detected.ext] || file.type || 'application/octet-stream';
      const entry = {
        id: makeId(),
        kind: detected.kind,
        name: cleanName(baseName(file.name), 'Untitled'),
        ext: detected.ext,
        mime,
        size: file.size,
        createdAt: new Date().toISOString(),
        data: new Blob([file], { type: mime }),
      };
      await idb(LIBRARY_STORE, 'readwrite', (s) => s.put(entry, entry.id));
      assets.push(publicBrowserAsset(entry));
    } catch (err) {
      const quota = err?.name === 'QuotaExceededError';
      errors.push({ name: file.name, error: quota ? 'This browser is out of storage space.' : (err?.message || 'Could not save file.') });
    }
  }
  return { assets, errors };
}

export async function renameAsset(id, name) {
  if (builtinAsset(id)) throw new StorageError("Built-in files can't be renamed.", 403);
  const clean = cleanName(name, '');
  if (!clean) throw new StorageError('A name is required.', 400);
  if (isServer()) {
    const { asset } = await api(`/api/library/${encodeURIComponent(id)}`, { method: 'PATCH', json: { name: clean } });
    return asset;
  }
  const entry = await idb(LIBRARY_STORE, 'readonly', (s) => s.get(id));
  if (!entry) throw new StorageError('Not found.', 404);
  entry.name = clean;
  await idb(LIBRARY_STORE, 'readwrite', (s) => s.put(entry, id));
  return publicBrowserAsset(entry);
}

export async function deleteAsset(id) {
  if (builtinAsset(id)) throw new StorageError("Built-in files can't be deleted.", 403);
  if (isServer()) {
    try {
      await api(`/api/library/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err.status !== 404) throw err;
    }
    return;
  }
  await idb(LIBRARY_STORE, 'readwrite', (s) => s.delete(id));
  const url = objectUrls.get(id);
  if (url) {
    objectUrls.delete(id);
    // Delay so anything still drawing this frame doesn't flash broken.
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

// ---- templates ----
// Server: DATA_DIR/templates/<id>.json. Browser: the IndexedDB templates store keyed by name.

function templateSummary(t) {
  return {
    id: t.id ?? t.name,
    name: t.name,
    savedAt: t.savedAt,
    cardCount: Array.isArray(t.cards) ? t.cards.length : 0,
    hasAudio: !!t.audio,
    hasBackground: !!t.background,
  };
}

function byName(a, b) {
  return String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' });
}

async function browserTemplates() {
  const all = (await idb(TEMPLATE_STORE, 'readonly', (s) => s.getAll())) || [];
  return all.filter((t) => t?.name && t?.cards?.length);
}

export async function listTemplates() {
  if (isServer()) {
    const { templates } = await api('/api/templates');
    return templates || [];
  }
  return (await browserTemplates()).map(templateSummary).sort(byName);
}

export async function getTemplate(id) {
  if (isServer()) {
    try {
      const { template } = await api(`/api/templates/${encodeURIComponent(id)}`);
      return template;
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }
  const t = await idb(TEMPLATE_STORE, 'readonly', (s) => s.get(id));
  return t ? { ...t, id: t.name } : null;
}

export async function findTemplateByName(name) {
  const key = String(name || '').trim().toLowerCase();
  return (await listTemplates()).find((t) => String(t.name).toLowerCase() === key) || null;
}

// Throws StorageError with status 409 when the name is taken.
export async function createTemplate(record) {
  if (isServer()) {
    const { template } = await api('/api/templates', { method: 'POST', json: record });
    return template;
  }
  if (await findTemplateByName(record.name)) throw new StorageError('A template with that name already exists.', 409);
  const saved = { ...record, savedAt: new Date().toISOString() };
  delete saved.id;
  await idb(TEMPLATE_STORE, 'readwrite', (s) => s.put(saved, saved.name));
  return templateSummary(saved);
}

export async function updateTemplate(id, record) {
  if (isServer()) {
    const { template } = await api(`/api/templates/${encodeURIComponent(id)}`, { method: 'PUT', json: record });
    return template;
  }
  const saved = { ...record, savedAt: new Date().toISOString() };
  delete saved.id;
  await idb(TEMPLATE_STORE, 'readwrite', (s) => {
    if (id !== saved.name) s.delete(id);
    return s.put(saved, saved.name);
  });
  return templateSummary(saved);
}

export async function renameTemplate(id, name) {
  const clean = String(name || '').trim().slice(0, 80);
  if (!clean) throw new StorageError('A name is required.', 400);
  if (isServer()) {
    const { template } = await api(`/api/templates/${encodeURIComponent(id)}`, { method: 'PATCH', json: { name: clean } });
    return template;
  }
  const t = await idb(TEMPLATE_STORE, 'readonly', (s) => s.get(id));
  if (!t) throw new StorageError('Not found.', 404);
  const clash = await findTemplateByName(clean);
  if (clash && clash.id !== id) throw new StorageError('A template with that name already exists.', 409);
  t.name = clean;
  await idb(TEMPLATE_STORE, 'readwrite', (s) => {
    s.delete(id);
    return s.put(t, clean);
  });
  return templateSummary(t);
}

export async function deleteTemplate(id) {
  if (isServer()) {
    try {
      await api(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err.status !== 404) throw err;
    }
    return;
  }
  await idb(TEMPLATE_STORE, 'readwrite', (s) => s.delete(id));
}

// Templates saved in this browser before the server library existed.
export async function listBrowserTemplates() {
  try {
    return (await browserTemplates()).sort(byName);
  } catch {
    return [];
  }
}

// ---- exports ----

function exportFileName(e) {
  return `${e.title} (${e.year}).mp4`;
}

// `art` is { poster: { blob, ext } }; only the server keeps it beside the video in the output folder.
export async function saveExport(blob, { title, year }, art = null) {
  if (isServer()) {
    const fd = new FormData();
    fd.append('title', title);
    fd.append('year', String(year));
    fd.append('video', blob, 'bump.mp4');
    if (art?.poster) fd.append('poster', art.poster.blob, `poster.${art.poster.ext}`);
    if (art?.nfo) {
      const nfoName = exportFileName({ title, year }).replace(/\.mp4$/i, '.nfo');
      fd.append('nfo', art.nfo.blob, nfoName);
    }
    return api('/api/exports', { method: 'POST', body: fd });
  }
  const entry = {
    id: makeId(),
    title,
    year,
    size: blob.size,
    createdAt: new Date().toISOString(),
    destination: 'browser',
    data: blob,
  };
  await idb(EXPORT_STORE, 'readwrite', (s) => s.put(entry, entry.id));
  return { export: { ...entry, data: undefined, fileName: exportFileName(entry) }, outputError: null };
}

export async function listExports() {
  if (isServer()) {
    const { exports } = await api('/api/exports');
    return exports || [];
  }
  const all = (await idb(EXPORT_STORE, 'readonly', (s) => s.getAll())) || [];
  return all
    .map(({ data, ...e }) => ({ ...e, fileName: exportFileName(e), outputPath: null }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// Returns { url, revoke } for playing or downloading an export.
export async function exportFileUrl(id, { download = false } = {}) {
  if (isServer()) {
    return { url: `/api/exports/${encodeURIComponent(id)}/file${download ? '?download' : ''}`, revoke() {} };
  }
  const entry = await idb(EXPORT_STORE, 'readonly', (s) => s.get(id));
  if (!entry) throw new StorageError('Export not found.', 404);
  const url = URL.createObjectURL(entry.data);
  return { url, revoke: () => setTimeout(() => URL.revokeObjectURL(url), 60000) };
}

export async function deleteExport(id) {
  if (isServer()) {
    try {
      await api(`/api/exports/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err.status !== 404) throw err;
    }
    return;
  }
  await idb(EXPORT_STORE, 'readwrite', (s) => s.delete(id));
}

// ---- server settings ----

export async function getServerSettings() {
  if (!serverFound) return null;
  const { settings } = await api('/api/settings');
  return settings;
}

export async function saveServerSettings(patch) {
  const { settings } = await api('/api/settings', { method: 'PUT', json: patch });
  return settings;
}

// Saving checks the folder the same way Test does; returns { settings, message }.
export async function saveOutputFolder(outputFolder) {
  return api('/api/settings', { method: 'PUT', json: { outputFolder } });
}

const APP_SETTINGS_KEY = 'ahoy-app-settings-v1';

function readLocalAppSettings() {
  try {
    const v = JSON.parse(localStorage.getItem(APP_SETTINGS_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// Brand + first-run state: settings.json on the server, localStorage in browser-only mode.
export async function getAppSettings() {
  if (isServer()) {
    const { settings } = await api('/api/settings');
    return { brand: settings.brand || null, setupDone: !!settings.setupDone };
  }
  const s = readLocalAppSettings();
  return { brand: s.brand || null, setupDone: !!s.setupDone };
}

// patch: { brand?, setupDone? }
export async function saveAppSettings(patch) {
  if (isServer()) {
    const { settings } = await api('/api/settings', { method: 'PUT', json: patch });
    return { brand: settings.brand || null, setupDone: !!settings.setupDone };
  }
  const s = { ...readLocalAppSettings(), ...patch };
  if (patch.brand) s.brand = { ...patch.brand, updatedAt: new Date().toISOString() };
  localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(s));
  return { brand: s.brand || null, setupDone: !!s.setupDone };
}

// Saves the choice on the server (it decides where every browser keeps its work) and carries
// setup progress and the brand's text and colors over, so switching doesn't restart setup. The
// logo stays behind with the rest of the old storage. Reload the page afterwards.
export async function setStorageMode(mode, carry = {}) {
  const { settings } = await api('/api/settings', { method: 'PUT', json: { storageMode: mode } });
  const brand = carry.brand ? { ...carry.brand, logo: null } : null;
  if (mode === 'browser') {
    const local = readLocalAppSettings();
    if (carry.setupDone) local.setupDone = true;
    if (!local.brand && brand) local.brand = brand;
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(local));
    return;
  }
  const patch = {};
  if (carry.setupDone && !settings.setupDone) patch.setupDone = true;
  if (!settings.brand && brand) patch.brand = brand;
  if (Object.keys(patch).length) await api('/api/settings', { method: 'PUT', json: patch });
}

// Back to first run, on the server (when there is one) and in this browser. Reload afterwards.
export async function resetSetup() {
  if (serverFound) await api('/api/settings/reset', { method: 'POST' });
  localStorage.removeItem(APP_SETTINGS_KEY);
}

export async function testOutputFolder(outputFolder) {
  return api('/api/settings/test-output', { method: 'POST', json: { outputFolder } });
}
