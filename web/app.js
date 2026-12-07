import * as storage from './storage.js';
import { initLibraryUi, toast, describeUploadErrors } from './library-ui.js';
import { initHelp, setHelp } from './help.js';
import { initBrandUi } from './brand-ui.js';
import { initArtworkUi, makeZip } from './artwork.js';
import { DEFAULT_COLORS, DEFAULT_SIGN_OFF_NAME } from './brand.js';

const $ = (sel) => document.querySelector(sel);

const canvas = $('#canvas');
const ctx = canvas.getContext('2d', { alpha: false });

const cardsEl = $('#cards');
const statusLine = $('#statusLine');
const logEl = $('#log'); // hidden in HTML (ok)
const progressBar = $('#progressBar');
const metaDuration = $('#metaDuration');

const btnPreview = $('#btnPreview');
const btnStop = $('#btnStop');
const btnExport = $('#btnExport');
const btnClearAll = $('#btnClearAll');
const btnBackToEditor = $('#btnBackToEditor');
const stageTitle = $('#stageTitle');
const stageSummary = $('#stageSummary');
const STAGE_SUMMARY_PREVIEW = stageSummary?.textContent || '';
const STAGE_SUMMARY_EXPORTED = 'This is the actual exported video, exactly as it was saved. Click Back to editor to keep editing.';
const btnAdd = $('#btnAdd');
const btnAddOutro = $('#btnAddOutro');
const btnLoadExample = $('#btnLoadExample');
const btnClear = $('#btnClear');
const btnTemplates = $('#btnTemplates');
const templatesPanel = $('#templatesPanel');

const templateSelect = $('#templateSelect');
const btnLoadTemplate = $('#btnLoadTemplate');
const btnSaveTemplate = $('#btnSaveTemplate');
const btnDeleteTemplate = $('#btnDeleteTemplate');
const btnExportTemplate = $('#btnExportTemplate');
const btnImportTemplate = $('#btnImportTemplate');
const templateImportFile = $('#templateImportFile');

const promptDialog = $('#promptDialog');
const promptDialogTitle = $('#promptDialogTitle');
const promptDialogMessage = $('#promptDialogMessage');
const promptDialogLabel = $('#promptDialogLabel');
const promptDialogInput = $('#promptDialogInput');
const promptDialogOk = $('#promptDialogOk');
const promptDialogCancel = $('#promptDialogCancel');

const btnBrowseAudio = $('#btnBrowseAudio');
const btnClearAudio = $('#btnClearAudio');
const audioFileName = $('#audioFileName');
const audioLoadedBlock = $('#audioLoadedBlock');
const audioPlayer = $('#audioPlayer');
const downloadLink = $('#downloadLink');
const resultVideo = $('#resultVideo');

const btnBrowseBg = $('#btnBrowseBg');
const btnClearBg = $('#btnClearBg');
const bgFileName = $('#bgFileName');
const bgPreviewWrap = $('#bgPreviewWrap');
const bgImagePreview = $('#bgImagePreview');
const bgFitEl = $('#bgFit');
const bgDimEl = $('#bgDim'); // Opacity
const bgMutePreviewEl = $('#bgMutePreview');
const bgLoopEl = $('#bgLoop');

const confirmDialog = $('#confirmDialog');
const confirmDialogTitle = $('#confirmDialogTitle');
const confirmDialogMessage = $('#confirmDialogMessage');
const confirmDialogOk = $('#confirmDialogOk');
const confirmDialogCancel = $('#confirmDialogCancel');

const resolutionSel = $('#resolution');
const fpsSel = $('#fps');
const fontFamilyEl = $('#fontFamily');
const fontFamilyPresetEl = $('#fontFamilyPreset');
const btnUploadFont = $('#btnUploadFont');
const userFontList = $('#userFontList');
const fontPreviewEl = $('#fontPreview');
const fontSizeEl = $('#fontSize');
const enableFadeEl = $('#enableFade');
const enableGrainEl = $('#enableGrain');
const textColorEl = $('#textColor');
const bgColorEl = $('#bgColor');
const btnApplyBrand = $('#btnApplyBrand');
const previewFrame = $('#previewFrame');
const optionTabs = [...document.querySelectorAll('.optionTab')];
const appNavTabs = [...document.querySelectorAll('.appNavTab')];
const bumpsActions = $('#bumpsActions');
const appFooter = $('.appFooter');
const btnResetSetup = $('#btnResetSetup');
const exportTitleEl = $('#exportTitle');
const exportNameHint = $('#exportNameHint');
const settingsOutputForm = $('#settingsOutputForm');
const settingsOutputFolder = $('#settingsOutputFolder');
const settingsOutputStatus = $('#settingsOutputStatus');
const storageStatus = $('#storageStatus');
const storageServerSetup = $('#storageServerSetup');
const outputSection = $('#outputSection');
const btnSaveOutputFolder = $('#btnSaveOutputFolder');
const btnTestOutputFolder = $('#btnTestOutputFolder');
const settingsOutputRequired = $('#settingsOutputRequired');
const settingsOutputTest = $('#settingsOutputTest');

const STORAGE_KEY = 'ahoy-draft-v1';
const DRAFT_VERSION = 2;
const TEMPLATE_KIND = 'ahoy-template';
const TEMPLATE_BUNDLE_KIND = 'ahoy-template-bundle';
const TEMPLATE_VERSION = 2;
const TEMPLATES_PANEL_KEY = 'ahoy-templates-panel-open';
const TEMPLATE_MIGRATION_KEY = 'ahoy-browser-templates-migration';
const OPTION_TAB_KEY = 'ahoy-option-tab';
const VIEWS = ['bumps', 'library', 'collection', 'settings'];
// Only for media that could not be saved to the Library and has to ride along in the draft.
const MAX_EMBED_BYTES = 32 * 1024 * 1024;
let saveProjectTimer = null;
let audioObjectUrl = null;
// { assetId, name, ext } for the loaded audio, or null when it is not in the Library.
let audioSource = null;
let serverSettings = null;
let libraryUi = null;
let brandUi = null;
let artworkUi = null;
let currentView = 'bumps';
let exportResultUrl = null;
let canvasTextEditEl = null;
let canvasTextEditCardIdx = null;
let isRestoringProject = false;

const DEFAULT_FONT_STACK = 'Helvetica Neue, Arial, sans-serif';
const FONT_PRESETS = [
  { id: 'default', label: 'Default (Adult Swim)', value: DEFAULT_FONT_STACK },
  { id: 'arial', label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { id: 'helvetica', label: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { id: 'verdana', label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { id: 'trebuchet', label: 'Trebuchet MS', value: '"Trebuchet MS", Helvetica, sans-serif' },
  { id: 'segoe', label: 'Segoe UI', value: '"Segoe UI", system-ui, sans-serif' },
  { id: 'system', label: 'System UI', value: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { id: 'georgia', label: 'Georgia', value: 'Georgia, "Times New Roman", serif' },
  { id: 'times', label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { id: 'courier', label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { id: 'consolas', label: 'Consolas', value: 'Consolas, "Courier New", monospace' },
  { id: 'impact', label: 'Impact', value: 'Impact, Haettenschweiler, sans-serif' },
  { id: 'arial-black', label: 'Arial Black', value: '"Arial Black", Gadget, sans-serif' },
  { id: 'comic', label: 'Comic Sans MS', value: '"Comic Sans MS", "Comic Sans", cursive' },
];

const USER_FONT_FAMILY_PREFIX = 'ahoy-font-';
const USER_FONT_ID_RE = /"ahoy-font-([0-9a-f-]{36})"/g;

// { id, name, stack, face } — face is null when the file failed to load
let userFonts = [];

function userFontStack(id) {
  return `"${USER_FONT_FAMILY_PREFIX}${id}", ${DEFAULT_FONT_STACK}`;
}

function isKnownFontStack(stack) {
  const s = (stack || '').trim();
  return FONT_PRESETS.some((p) => p.value === s) || userFonts.some((f) => f.stack === s);
}

function describeUnknownFontStack(stack) {
  if (stack.startsWith(`"${USER_FONT_FAMILY_PREFIX}`)) return 'Missing uploaded font';
  const first = stack.split(',')[0].replace(/["']/g, '').trim();
  return `Saved: ${first || stack}`;
}

function fillFontSelect(selectEl, currentStack, { includeCardDefault = false } = {}) {
  if (!selectEl) return;
  const cur = (currentStack || '').trim();
  selectEl.innerHTML = '';
  const addOption = (parent, value, label, family) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    if (family) opt.style.fontFamily = family;
    parent.appendChild(opt);
  };
  const addGroup = (label) => {
    const group = document.createElement('optgroup');
    group.label = label;
    selectEl.appendChild(group);
    return group;
  };

  if (includeCardDefault) addOption(selectEl, '', 'Default (Text style)');
  const builtIn = addGroup('Built-in');
  for (const p of FONT_PRESETS) addOption(builtIn, p.value, p.label, p.value);
  if (userFonts.length) {
    const yours = addGroup('Your fonts');
    for (const f of userFonts) {
      addOption(yours, f.stack, f.face ? f.name : `${f.name} (failed to load)`, f.stack);
    }
  }
  // Drafts/templates may reference a typed CSS stack or a deleted upload; keep it selectable.
  if (cur && !isKnownFontStack(cur)) {
    addOption(addGroup('This draft'), cur, describeUnknownFontStack(cur), cur);
  }
  selectEl.value = cur;
}

function syncGlobalFontPickerFromValue() {
  if (!fontFamilyPresetEl || !fontFamilyEl) return;
  const stack = fontFamilyEl.value.trim() || DEFAULT_FONT_STACK;
  fontFamilyEl.value = stack;
  fillFontSelect(fontFamilyPresetEl, stack);
  if (fontPreviewEl) {
    fontPreviewEl.style.fontFamily = stack;
    fontPreviewEl.textContent = 'Ahoy.';
  }
}

function setTextStyleFont(stack) {
  fontFamilyEl.value = stack || DEFAULT_FONT_STACK;
  syncGlobalFontPickerFromValue();
  updateMeta();
  refreshCanvasFromSettings();
  syncCardTextStyles();
  scheduleSaveProject();
}

// Collapsed cards preview their text in the card's font; cards without an override follow Text style.
function syncCardTextStyles() {
  for (const wrap of cardsEl.querySelectorAll('.cardItem')) {
    const card = cardElToCard.get(wrap);
    const summary = wrap.querySelector('[data-field="summary-text"]');
    if (!card || !summary) continue;
    summary.style.fontFamily = getCardTextStyle(card).fontFamily;
  }
}

function initFontPicker() {
  if (!fontFamilyEl.value.trim()) fontFamilyEl.value = DEFAULT_FONT_STACK;
  syncGlobalFontPickerFromValue();

  fontFamilyPresetEl?.addEventListener('change', () => {
    setTextStyleFont(fontFamilyPresetEl.value);
  });

  btnUploadFont?.addEventListener('click', async () => {
    const choice = await libraryUi.chooseMedia(btnUploadFont, {
      kinds: ['font'], title: 'Choose a font', multiple: true,
    });
    if (!choice) return;
    if (choice.files) {
      await uploadUserFonts(choice.files);
      return;
    }
    const font = userFonts.find((f) => f.id === choice.asset.id) || await registerUserFont(choice.asset);
    if (!userFonts.includes(font)) {
      userFonts.push(font);
      sortUserFonts();
    }
    setTextStyleFont(font.stack);
    refreshFontPickers();
    setStatus(`Set ${font.name} as the Text style font.`);
  });
  btnApplyBrand?.addEventListener('click', () => {
    const brand = brandUi?.getBrand();
    if (!brand) {
      toast('No brand yet. Set your colors and font in Settings → Brand first.', {
        action: { label: 'Open Brand', onClick: () => setView('settings'), help: 'Go to Settings → Brand to set your colors, font and logo.' },
      });
      return;
    }
    setStatus(describeBrandApply(applyBrandToBump(brand)));
  });
}

async function registerUserFont(meta) {
  const entry = { id: meta.id, name: meta.name || 'Font', stack: userFontStack(meta.id), face: null };
  try {
    const face = new FontFace(`${USER_FONT_FAMILY_PREFIX}${meta.id}`, `url("${meta.url}")`);
    await face.load();
    document.fonts.add(face);
    entry.face = face;
  } catch (err) {
    log(`Font "${entry.name}" failed to load: ${err?.message || err}`);
  }
  return entry;
}

function sortUserFonts() {
  userFonts.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

async function loadUserFonts() {
  let list = [];
  try {
    list = await storage.listAssets(['font']);
  } catch (err) {
    log(`Could not read saved fonts: ${err?.message || err}`);
  }
  for (const f of userFonts) if (f.face) document.fonts.delete(f.face);
  userFonts = await Promise.all(list.map((f) => registerUserFont(f)));
  sortUserFonts();
  renderUserFontList();
}

async function addFontAssets(assets) {
  const added = [];
  for (const asset of assets) {
    if (asset.kind !== 'font' || userFonts.some((f) => f.id === asset.id)) continue;
    const entry = await registerUserFont(asset);
    userFonts.push(entry);
    added.push(entry);
  }
  if (added.length) {
    sortUserFonts();
    refreshFontPickers();
  }
  return added;
}

function renderUserFontList() {
  if (btnUploadFont) {
    const where = storage.isServer() ? 'the Library on the Ahoy server' : 'the Library in this browser only';
    setHelp(btnUploadFont, `Add a TTF, OTF, WOFF or WOFF2 font (up to 10 MB) from your computer or the Library, and use it as the default font. New fonts are saved to ${where}.`);
  }
  if (!userFontList) return;
  userFontList.innerHTML = '';
  userFontList.hidden = userFonts.length === 0;
  for (const f of userFonts) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'userFontName';
    name.textContent = f.face ? f.name : `${f.name} (failed to load)`;
    name.style.fontFamily = f.stack;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small secondary';
    del.textContent = 'Delete';
    setHelp(del, `Delete ${f.name} from the Library (asks first). Text using it switches back to the default font.`);
    del.addEventListener('click', () => deleteUserFont(f.id));
    li.append(name, del);
    userFontList.appendChild(li);
  }
}

function refreshFontPickers() {
  syncGlobalFontPickerFromValue();
  brandUi?.refreshFontSelect();
  renderUserFontList();
  renderCardsUI();
  updateMeta();
  refreshCanvasFromSettings();
}

async function uploadUserFonts(files, { setTextStyle = true } = {}) {
  const problems = [];
  const readable = [];
  for (const file of files) {
    if (storage.guessKindFromFile(file) !== 'font') {
      problems.push(`${file.name}: not a TTF, OTF, WOFF or WOFF2 file`);
      continue;
    }
    try {
      await new FontFace('ahoy-font-probe', await file.arrayBuffer()).load();
      readable.push(file);
    } catch {
      problems.push(`${file.name}: the browser could not read this font`);
    }
  }
  let lastAdded = null;
  if (readable.length) {
    setStatus(`Adding ${readable.length === 1 ? readable[0].name : `${readable.length} fonts`}…`);
    try {
      const { assets, errors } = await storage.uploadAssets(readable);
      problems.push(...errors.map((e) => `${e.name}: ${e.error}`));
      const added = await addFontAssets(assets);
      lastAdded = added[added.length - 1] || null;
    } catch (err) {
      problems.push(err?.message || String(err));
    }
  }
  if (lastAdded && setTextStyle) setTextStyleFont(lastAdded.stack);
  refreshFontPickers();
  if (problems.length) {
    setStatus(`Could not add ${problems.length === 1 ? 'font' : 'some fonts'}: ${problems.join('; ')}`);
  } else if (lastAdded && setTextStyle) {
    setStatus(`Added ${lastAdded.name} to the Library and set it as the Text style font. It is also under "Your fonts" on each card.`);
  }
  return lastAdded;
}

// "Add font" flow shared by Text style and Brand: upload or pick from the Library.
async function chooseFont(anchor, { setTextStyle = true } = {}) {
  const choice = await libraryUi.chooseMedia(anchor, { kinds: ['font'], title: 'Choose a font', multiple: true });
  if (!choice) return null;
  if (choice.files) return uploadUserFonts(choice.files, { setTextStyle });
  let font = userFonts.find((f) => f.id === choice.asset.id);
  if (!font) {
    font = await registerUserFont(choice.asset);
    userFonts.push(font);
    sortUserFonts();
  }
  if (setTextStyle) setTextStyleFont(font.stack);
  refreshFontPickers();
  return font;
}

function fontUsageCount(stack) {
  return cards.filter((c) => (c.fontFamily || '').trim() === stack).length
    + (fontFamilyEl.value.trim() === stack ? 1 : 0);
}

function forgetUserFont(id) {
  const font = userFonts.find((f) => f.id === id);
  if (!font) return;
  if (font.face) document.fonts.delete(font.face);
  userFonts = userFonts.filter((f) => f.id !== id);
  if (fontFamilyEl.value.trim() === font.stack) fontFamilyEl.value = DEFAULT_FONT_STACK;
  for (const c of cards) {
    if ((c.fontFamily || '').trim() === font.stack) c.fontFamily = undefined;
  }
  brandUi?.onFontDeleted(font.stack);
  refreshFontPickers();
  scheduleSaveProject();
}

async function deleteUserFont(id) {
  const font = userFonts.find((f) => f.id === id);
  if (!font) return;
  const ok = await showConfirm(
    fontUsageCount(font.stack)
      ? `Delete "${font.name}" from the Library? Text using it will switch back to the default font.`
      : `Delete "${font.name}" from the Library?`,
    { title: 'Delete font', confirmLabel: 'Delete' },
  );
  if (!ok) return;
  try {
    await storage.deleteAsset(id);
  } catch (err) {
    setStatus(`Could not delete font: ${err?.message || err}`);
    return;
  }
  forgetUserFont(id);
  setStatus(`Deleted ${font.name}.`);
}

const PRESET_OPTIONS = `
  <option value="top-left">Top Left</option>
  <option value="top">Top</option>
  <option value="top-right">Top Right</option>
  <option value="left">Left</option>
  <option value="center">Center</option>
  <option value="right">Right</option>
  <option value="bottom-left">Bottom Left</option>
  <option value="bottom">Bottom</option>
  <option value="bottom-right">Bottom Right</option>
  <option value="custom">Custom (dragged)</option>
`;

/* ✅ autosize textarea helper */
function autosizeTA(ta){
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
}

// --- Per-card position helpers ---
function syncAudioUi(name, { restored = false } = {}) {
  const has = !!getAudioPersistSrc();
  if (audioFileName) {
    if (has) {
      const label = name || 'Audio loaded';
      audioFileName.textContent = restored ? `${label} (restored)` : label;
    } else {
      audioFileName.textContent = 'No audio';
    }
  }
  if (btnBrowseAudio) {
    btnBrowseAudio.textContent = has ? 'Replace audio' : 'Choose audio';
  }
  if (btnClearAudio) btnClearAudio.hidden = !has;
  if (audioLoadedBlock) audioLoadedBlock.hidden = !has;
  syncOptionTabDots();
}

function frameLuminance(canvas) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 16) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    count++;
  }
  return count ? sum / count : 0;
}

function captureVideoFrame(videoEl) {
  return new Promise((resolve) => {
    const src = videoEl.currentSrc || videoEl.src;
    if (!src) { resolve(null); return; }

    const thumb = document.createElement('video');
    thumb.muted = true;
    thumb.playsInline = true;
    thumb.preload = 'auto';

    const seekRatios = [0.5, 0.35, 0.65, 0.2, 0.8];
    let ratioIdx = 0;
    let bestDataUrl = null;
    let bestLuma = 0;

    const cleanup = () => {
      thumb.removeEventListener('seeked', onSeeked);
      thumb.removeAttribute('src');
      try { thumb.load(); } catch {}
      thumb.remove();
    };

    const finish = (dataUrl) => {
      cleanup();
      resolve(dataUrl || bestDataUrl);
    };

    const tryNextSeek = () => {
      const duration = thumb.duration;
      if (!Number.isFinite(duration) || duration <= 0 || ratioIdx >= seekRatios.length) {
        finish(bestDataUrl);
        return;
      }
      const ratio = seekRatios[ratioIdx++];
      const t = Math.min(Math.max(0, duration - 0.04), Math.max(0, duration * ratio));
      try { thumb.currentTime = t; }
      catch { finish(bestDataUrl); }
    };

    const onSeeked = () => {
      try {
        const w = thumb.videoWidth;
        const h = thumb.videoHeight;
        if (!w || !h) { tryNextSeek(); return; }

        const maxH = 72;
        const scale = Math.min(1, maxH / h);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        canvas.getContext('2d').drawImage(thumb, 0, 0, canvas.width, canvas.height);

        const luma = frameLuminance(canvas);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (luma > bestLuma) {
          bestLuma = luma;
          bestDataUrl = dataUrl;
        }
        // Bright enough — stop early (skip mostly-black frames)
        if (luma >= 18) {
          finish(dataUrl);
          return;
        }
        tryNextSeek();
      } catch {
        tryNextSeek();
      }
    };

    thumb.addEventListener('error', () => finish(null), { once: true });
    thumb.addEventListener('seeked', onSeeked);
    thumb.addEventListener('loadedmetadata', () => tryNextSeek(), { once: true });

    thumb.src = src;
    thumb.load();
  });
}

function syncBgPreview() {
  if (!bgPreviewWrap || !bgImagePreview) return;

  if (bg.type === 'image' && bg.el) {
    bgImagePreview.src = bg.url || bg.el.src;
    bgImagePreview.alt = bgFileName?.textContent || 'Background image';
    bgPreviewWrap.hidden = false;
    return;
  }

  if (bg.type === 'video' && bg.el) {
    bgPreviewWrap.hidden = false;
    bgImagePreview.alt = bgFileName?.textContent || 'Background video';
    captureVideoFrame(bg.el).then((poster) => {
      if (bg.type !== 'video' || !bg.el) return;
      if (poster) bgImagePreview.src = poster;
      else bgPreviewWrap.hidden = true;
    });
    return;
  }

  bgPreviewWrap.hidden = true;
  bgImagePreview.removeAttribute('src');
  bgImagePreview.alt = '';
}

function syncBgUi(name, { restored = false } = {}) {
  if (!bgFileName) return;
  if (bg.type === 'image' || bg.type === 'video') {
    const label = name || (bg.type === 'video' ? 'Video background' : 'Image background');
    bgFileName.textContent = restored ? `${label} (restored)` : label;
  } else {
    bgFileName.textContent = 'No background';
  }
  if (btnBrowseBg) {
    btnBrowseBg.textContent = bg.type !== 'none' ? 'Replace file' : 'Choose file';
  }
  if (btnClearBg) btnClearBg.hidden = bg.type === 'none';
  syncBgPreview();
  syncOptionTabDots();
}

function getAudioPersistSrc() {
  const src = audioPlayer?.getAttribute('src')?.trim() || '';
  if (!src || src === window.location.href) return '';
  return src;
}

function projectHasContent() {
  return cards.length > 0 || !!getAudioPersistSrc() || bg.type !== 'none';
}

let confirmResolve = null;

function showConfirm(message, { title = 'Are you sure?', confirmLabel = 'Confirm', cancelLabel = 'Cancel' } = {}) {
  return new Promise((resolve) => {
    if (!confirmDialog) {
      resolve(window.confirm(message));
      return;
    }
    if (confirmResolve) confirmResolve(false);

    confirmResolve = resolve;
    confirmDialogTitle.textContent = title;
    confirmDialogMessage.textContent = message;
    confirmDialogOk.textContent = confirmLabel;
    confirmDialogCancel.textContent = cancelLabel;
    confirmDialog.hidden = false;

    const finish = (result) => {
      confirmDialog.hidden = true;
      document.removeEventListener('keydown', onKeydown);
      confirmDialogOk.onclick = null;
      confirmDialogCancel.onclick = null;
      const backdrop = confirmDialog.querySelector('[data-confirm-cancel]');
      if (backdrop) backdrop.onclick = null;
      const r = confirmResolve;
      confirmResolve = null;
      r?.(result);
    };

    const onKeydown = (e) => {
      if (confirmDialog.hidden) return;
      if (e.key === 'Escape') finish(false);
      if (e.key === 'Enter') finish(true);
    };

    confirmDialogOk.onclick = () => finish(true);
    confirmDialogCancel.onclick = () => finish(false);
    const backdrop = confirmDialog.querySelector('[data-confirm-cancel]');
    if (backdrop) backdrop.onclick = () => finish(false);
    document.addEventListener('keydown', onKeydown);
    confirmDialogOk.focus();
  });
}

let promptResolve = null;

function showPrompt(message, {
  title = 'Save',
  label = 'Name',
  defaultValue = '',
  confirmLabel = 'Save',
  cancelLabel = 'Cancel',
} = {}) {
  return new Promise((resolve) => {
    if (!promptDialog || !promptDialogInput) {
      const v = window.prompt(message, defaultValue);
      resolve(v == null ? null : String(v).trim());
      return;
    }
    if (promptResolve) promptResolve(null);

    promptResolve = resolve;
    promptDialogTitle.textContent = title;
    promptDialogMessage.textContent = message;
    if (promptDialogLabel) promptDialogLabel.textContent = label;
    promptDialogInput.value = defaultValue;
    promptDialogOk.textContent = confirmLabel;
    promptDialogCancel.textContent = cancelLabel;
    promptDialog.hidden = false;

    const finish = (result) => {
      promptDialog.hidden = true;
      document.removeEventListener('keydown', onKeydown);
      promptDialogOk.onclick = null;
      promptDialogCancel.onclick = null;
      const backdrop = promptDialog.querySelector('[data-prompt-cancel]');
      if (backdrop) backdrop.onclick = null;
      const r = promptResolve;
      promptResolve = null;
      r?.(result);
    };

    const onKeydown = (e) => {
      if (promptDialog.hidden) return;
      if (e.key === 'Escape') finish(null);
      if (e.key === 'Enter') finish(promptDialogInput.value.trim() || null);
    };

    promptDialogOk.onclick = () => finish(promptDialogInput.value.trim() || null);
    promptDialogCancel.onclick = () => finish(null);
    const backdrop = promptDialog.querySelector('[data-prompt-cancel]');
    if (backdrop) backdrop.onclick = () => finish(null);
    document.addEventListener('keydown', onKeydown);
    promptDialogInput.focus();
    promptDialogInput.select();
  });
}

function normalizeTemplateName(name) {
  return String(name || '').trim().slice(0, 60);
}

function slugifyTemplateName(name) {
  return normalizeTemplateName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'template';
}

function isValidTemplateData(data) {
  return data?.kind === TEMPLATE_KIND
    && (data?.version === 1 || data?.version === TEMPLATE_VERSION)
    && Array.isArray(data.cards)
    && data.cards.length > 0
    && typeof data.name === 'string'
    && data.name.trim();
}

function savedMediaPresent(saved) {
  return !!(saved?.assetId || saved?.dataUrl || saved?.src);
}

function describeTemplateLoad(data) {
  const hasAudio = savedMediaPresent(data.audio);
  const hasBackground = savedMediaPresent(data.background);
  const parts = ['cards and text style'];
  if (hasAudio) parts.push('audio');
  if (hasBackground) parts.push('background');
  const kept = [];
  if (!hasAudio) kept.push('audio');
  if (!hasBackground) kept.push('background');
  let msg = `Load template "${data.name}"?\n\nThis will replace ${parts.join(', ')}.`;
  if (kept.length) msg += `\n\nYour current ${kept.join(' and ')} will stay.`;
  return msg;
}

function revokeOwnedUrl(url) {
  if (url?.startsWith('blob:')) {
    try { URL.revokeObjectURL(url); } catch {}
  }
}

function clearAudio({ skipSave = false } = {}) {
  revokeOwnedUrl(audioObjectUrl);
  audioObjectUrl = null;
  audioSource = null;
  try { audioPlayer.pause(); } catch {}
  audioPlayer.removeAttribute('src');
  audioPlayer.src = '';
  try { audioPlayer.load(); } catch {}
  syncAudioUi();
  if (!skipSave) scheduleSaveProject(true);
}

function clearBackground({ skipSave = false } = {}) {
  if (bg.ownedUrl) revokeOwnedUrl(bg.url);
  bg = { type: 'none', url: null, el: null };
  syncBgVideoControls();
  syncBgUi();
  if (!isPreviewing) redrawIdle();
  if (!skipSave) scheduleSaveProject(true);
}

const blobToDataUrl = storage.blobToDataUrl;

async function urlToDataUrl(url, maxBytes) {
  const res = await fetch(url);
  const blob = await res.blob();
  if (blob.size > maxBytes) return { dataUrl: null, tooLarge: true, size: blob.size };
  return { dataUrl: await blobToDataUrl(blob), tooLarge: false, size: blob.size };
}

function isStaticAppUrl(url) {
  return !!url && !/^(blob|data):/.test(url) && !url.startsWith('/api/');
}

function currentYear() {
  return new Date().getFullYear();
}

function getExportName() {
  const title = (exportTitleEl?.value || '').trim() || 'Bump';
  return { title, year: currentYear() };
}

// Mirrors the server's cleanTitle so the browser download matches the saved file name.
function exportFileName({ title, year }) {
  const clean = title
    .replace(/\s*:\s*/g, ' - ')
    .replace(/[/\\]+/g, ' ')
    .replace(/[\u0000-\u001f<>"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120) || 'Bump';
  return `${clean} (${year}).mp4`;
}

const EXPORT_DEST_BROWSER = 'Exports download to your browser.';
const EXPORT_DEST_FOLDER = 'Exports are saved to the output folder only. Download a copy from Library → Exports.';

function outputFolderActive() {
  return !!(storage.isServer() && serverSettings?.outputActive);
}

function syncExportNameHint() {
  const dest = outputFolderActive() ? EXPORT_DEST_FOLDER : EXPORT_DEST_BROWSER;
  setHelp(btnExport, `Render the bump to an MP4 named "${exportFileName(getExportName())}" (set the title under Output). ${dest}`);
  if (!exportNameHint) return;
  exportNameHint.textContent = `Saves as "${exportFileName(getExportName())}". ${dest}`;
}

function goToExports() {
  setView('library');
  document.querySelector('#libExportsSection')?.scrollIntoView({ block: 'start' });
}

function getSettingsForStorage() {
  return {
    resolution: resolutionSel?.value,
    fps: fpsSel?.value,
    fontFamily: fontFamilyEl?.value,
    fontSize: fontSizeEl?.value,
    enableFade: !!enableFadeEl?.checked,
    enableGrain: !!enableGrainEl?.checked,
    bgFit: bgFitEl?.value,
    bgDim: bgDimEl?.value,
    bgMute: !!bgMutePreviewEl?.checked,
    bgLoop: !!bgLoopEl?.checked,
    exportTitle: exportTitleEl?.value || '',
    textColor: textColorEl?.value || DEFAULT_COLORS.text,
    bgColor: bgColorEl?.value || DEFAULT_COLORS.background,
  };
}

// Drafts and templates from before colors existed were white on black.
function applyColorSettingsFromStorage(s) {
  if (textColorEl) textColorEl.value = /^#[0-9a-f]{6}$/i.test(s?.textColor || '') ? s.textColor : DEFAULT_COLORS.text;
  if (bgColorEl) bgColorEl.value = /^#[0-9a-f]{6}$/i.test(s?.bgColor || '') ? s.bgColor : DEFAULT_COLORS.background;
}

function getColors() {
  return {
    text: textColorEl?.value || DEFAULT_COLORS.text,
    background: bgColorEl?.value || DEFAULT_COLORS.background,
  };
}

function hexToRgba(hex, a) {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// The brand the bump's cards were last built or updated with, so Apply can find the sign-off
// and logo cards it put there.
let bumpBrand = null;

function snapshotBrand(brand) {
  return brand ? { signOffName: brand.signOffName || '', logoAssetId: brand.logo?.assetId || null } : null;
}

const OUTRO_FALLBACK_TEXT = 'Enjoy!';
const OUTRO_LOGO_SCALE = 56;

// An ordinary card prefilled from the brand: the logo with the sign-off name under it, either one
// alone (the name centered), or "Enjoy!" when neither is set.
function makeOutroCard(brand) {
  const name = (brand?.signOffName || '').trim();
  const hasLogo = !!(brand?.logo && brand.logoUrl);
  const card = { text: '', duration: 3.5, pos: { preset: 'center', x: 0.5, y: 0.5, dvd: false }, image: null };
  if (hasLogo && name) {
    card.text = name;
    card.pos = { preset: 'custom', x: 0.5, y: 0.80, dvd: false };
    card.fontSize = 44;
  } else if (!hasLogo) {
    card.text = name || OUTRO_FALLBACK_TEXT;
  }
  if (hasLogo) {
    attachCardImageSource(card, { url: brand.logoUrl, name: brand.logo.name, assetId: brand.logo.assetId }, {
      scale: OUTRO_LOGO_SCALE, pos: { preset: 'center', x: 0.5, y: 0.5 },
    });
  }
  if (!bumpBrand) bumpBrand = snapshotBrand(brand);
  return card;
}

// Brand font and colors, plus the cards that carry the brand: any card whose text is a previous
// (or the default) sign-off name gets the new one, and any card showing the example mascot or a
// previous logo gets the new logo at the same size and position. Other cards are left alone.
function applyBrandToBump(brand, { previous = [] } = {}) {
  if (!brand) return { signOffs: 0, logos: 0 };
  applyBrandStyle(brand);
  const prev = [...previous, bumpBrand].filter(Boolean).map((b) => (b.logoAssetId !== undefined ? b : snapshotBrand(b)));
  const names = new Set([DEFAULT_SIGN_OFF_NAME, ...prev.map((b) => b.signOffName)].map((n) => (n || '').trim()).filter(Boolean));
  const logoIds = new Set(prev.map((b) => b.logoAssetId).filter(Boolean));
  const newName = (brand.signOffName || '').trim();
  const hasLogo = !!(brand.logo && brand.logoUrl);
  let signOffs = 0, logos = 0;
  for (const card of cards) {
    if (newName && names.has((card.text || '').trim()) && card.text.trim() !== newName) {
      card.text = newName;
      signOffs++;
    }
    const img = card.image;
    if (!hasLogo || !img || img.assetId === brand.logo.assetId) continue;
    const isExample = !img.assetId && String(img.url || '').includes('example-pirate-dog.png');
    if (isExample || logoIds.has(img.assetId)) {
      attachCardImageSource(card, { url: brand.logoUrl, name: brand.logo.name, assetId: brand.logo.assetId }, {
        scale: getImageScalePct(card), pos: { ...getImagePos(card) },
      });
      logos++;
    }
  }
  bumpBrand = snapshotBrand(brand);
  renderCardsUI();
  scheduleSaveProject();
  if (!isPreviewing) redrawIdle();
  return { signOffs, logos };
}

function describeBrandApply({ signOffs, logos }) {
  const parts = ['font and colors'];
  if (logos) parts.push(`logo (${logos} card${logos === 1 ? '' : 's'})`);
  if (signOffs) parts.push(`sign-off name (${signOffs} card${signOffs === 1 ? '' : 's'})`);
  return `Applied your brand ${parts.length === 3 ? `${parts[0]}, ${parts[1]} and ${parts[2]}` : parts.join(' and ')} to this bump.`;
}

function applyBrandStyle(brand, { save = true } = {}) {
  if (!brand) return;
  if (textColorEl) textColorEl.value = brand.colors.text;
  if (bgColorEl) bgColorEl.value = brand.colors.background;
  if (brand.fontFamily) {
    fontFamilyEl.value = brand.fontFamily;
    syncGlobalFontPickerFromValue();
  }
  updateMeta();
  refreshCanvasFromSettings();
  if (save) scheduleSaveProject();
}

function applyTextSettingsFromStorage(s) {
  if (!s) return;
  if (fontFamilyEl && s.fontFamily != null) fontFamilyEl.value = s.fontFamily;
  syncGlobalFontPickerFromValue();
  if (fontSizeEl && s.fontSize != null) fontSizeEl.value = s.fontSize;
  if (enableFadeEl) enableFadeEl.checked = !!s.enableFade;
  if (enableGrainEl) enableGrainEl.checked = !!s.enableGrain;
}

function applyBgSettingsFromStorage(s) {
  if (!s) return;
  if (bgFitEl && s.bgFit) bgFitEl.value = s.bgFit;
  if (bgDimEl && s.bgDim != null) bgDimEl.value = s.bgDim;
  if (bgMutePreviewEl) bgMutePreviewEl.checked = s.bgMute !== false;
  if (bgLoopEl) bgLoopEl.checked = s.bgLoop !== false;
}

function applyOutputSettingsFromStorage(s) {
  if (!s) return;
  if (resolutionSel && s.resolution) resolutionSel.value = s.resolution;
  if (fpsSel && s.fps) fpsSel.value = s.fps;
  if (exportTitleEl) exportTitleEl.value = s.exportTitle || '';
  syncExportNameHint();
}

function applySettingsFromStorage(s) {
  applyTextSettingsFromStorage(s);
  applyColorSettingsFromStorage(s);
  applyBgSettingsFromStorage(s);
  applyOutputSettingsFromStorage(s);
  initFontResolutionTracking();
  syncBgVideoControls();
}

// Media not in the Library (upload failed, or the bundled example) is stored inline as before.
async function serializeLooseMedia(url, label, warnings) {
  if (isStaticAppUrl(url)) return { src: url };
  try {
    const { dataUrl, tooLarge, size } = await urlToDataUrl(url, MAX_EMBED_BYTES);
    if (dataUrl) return { dataUrl };
    if (tooLarge) {
      warnings.push(`${label} (${Math.round(size / 1024 / 1024)} MB) isn't in the Library and is too large to keep in the draft. Add it to the Library to keep it.`);
    }
  } catch {
    warnings.push(`${label} could not be saved in the draft.`);
  }
  return null;
}

async function serializeProject() {
  const warnings = [];
  const serializedCards = [];
  for (const [i, card] of cards.entries()) {
    ensureCardDefaults(card);
    const entry = {
      text: card.text || '',
      duration: card.duration,
      pos: { ...card.pos },
      fontFamily: card.fontFamily,
      fontSize: card.fontSize,
    };
    if (card.image?.el && card.image?.url) {
      const meta = {
        name: card.image.name || 'image',
        scale: getImageScalePct(card),
        pos: { ...getImagePos(card) },
      };
      if (card.image.assetId) {
        entry.image = { ...meta, assetId: card.image.assetId };
      } else {
        const loose = await serializeLooseMedia(card.image.url, `Card ${i + 1} image`, warnings);
        if (loose) entry.image = { ...meta, ...loose };
      }
    }
    serializedCards.push(entry);
  }

  let audio = null;
  const audioSrc = getAudioPersistSrc();
  if (audioSrc) {
    const name = audioSource?.name || audioFileName?.textContent?.replace(/ \(restored\)$/, '') || 'audio';
    if (audioSource?.assetId) {
      audio = { name, assetId: audioSource.assetId, ext: audioSource.ext };
    } else if (audioSrc.startsWith('data:')) {
      audio = { name, dataUrl: audioSrc };
    } else {
      const loose = await serializeLooseMedia(audioSrc, 'Audio', warnings);
      if (loose) audio = { name, ...loose };
    }
  }

  let background = null;
  if (bg.type !== 'none' && bg.url) {
    const name = bg.name || bgFileName?.textContent?.replace(/ \(restored\)$/, '') || 'background';
    if (bg.assetId) {
      background = { type: bg.type, name, assetId: bg.assetId };
    } else {
      const loose = await serializeLooseMedia(bg.url, 'Background', warnings);
      if (loose) background = { type: bg.type, name, ...loose };
    }
  }

  if (warnings.length) setStatus(warnings.join(' '));

  return {
    version: DRAFT_VERSION,
    cards: serializedCards,
    settings: getSettingsForStorage(),
    selectedCardIndex,
    lastSelectedCardIndex,
    audio,
    background,
    artwork: artworkUi?.serialize() || null,
  };
}

async function saveProjectToStorage() {
  if (isRestoringProject || !cards.length) return;
  let data;
  try {
    data = await serializeProject();
    await storage.setDraft(data);
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  } catch (err) {
    console.warn('Could not save draft', err);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data || await serializeProject()));
    } catch {}
  }
}

function scheduleSaveProject(immediate = false) {
  if (isRestoringProject) return;
  clearTimeout(saveProjectTimer);
  if (immediate) {
    saveProjectToStorage();
    return;
  }
  saveProjectTimer = setTimeout(() => { saveProjectToStorage(); }, 600);
}

async function clearProjectStorage() {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  try { await storage.removeDraft(); } catch {}
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

const EXT_BY_MIME = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg',
  'image/avif': 'avif', 'image/bmp': 'bmp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
  'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac',
  'audio/webm': 'weba', 'audio/opus': 'opus',
};

function fileNameWithExt(name, mime, fallback) {
  const base = String(name || fallback).trim() || fallback;
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  const ext = EXT_BY_MIME[String(mime || '').toLowerCase()];
  return ext ? `${base}.${ext}` : base;
}

// Copies inline (legacy draft/template) media into the Library. Resolves the new asset or null.
async function adoptIntoLibrary(url, name, fallbackName) {
  try {
    const blob = await (await fetch(url)).blob();
    const fileName = fileNameWithExt(name, blob.type, fallbackName);
    // Loading the same legacy template twice shouldn't fill the Library with copies.
    const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, '');
    const existing = (await storage.listAssets()).find((a) => a.size === blob.size && a.name === base);
    if (existing) return existing;
    const file = new File([blob], fileName, { type: blob.type });
    const { assets } = await storage.uploadAssets([file]);
    return assets[0] || null;
  } catch (err) {
    console.warn('Could not move media into the Library', err);
    return null;
  }
}

let missingAssetNames = [];

function noteMissingAsset(name) {
  missingAssetNames.push(name || 'a file');
  clearTimeout(noteMissingAsset.timer);
  noteMissingAsset.timer = setTimeout(() => {
    const names = [...new Set(missingAssetNames)];
    missingAssetNames = [];
    setStatus(`Missing from the Library: ${names.join(', ')}. It may have been deleted; add it again.`);
  }, 50);
}

// Resolves { url, assetId } for saved media (Library ref, inline data, or app URL), or null.
async function resolveSavedMedia(saved) {
  if (saved?.assetId) {
    const url = await storage.resolveAssetUrl(saved.assetId).catch(() => null);
    if (url) return { url, assetId: saved.assetId };
  }
  if (saved?.dataUrl) return { url: saved.dataUrl, assetId: null, inline: true };
  if (saved?.src) return { url: saved.src, assetId: null };
  if (saved?.assetId) noteMissingAsset(saved.name);
  return null;
}

function attachCardImageSource(card, { url, name, assetId = null, ownedUrl = false }, { scale = 65, pos } = {}) {
  return loadImageFromDataUrl(url).then((img) => {
    if (!cards.includes(card)) return false;
    if (card.image?.ownedUrl && card.image.url !== url) revokeOwnedUrl(card.image.url);
    card.image = {
      url,
      el: img,
      name: name || 'image',
      assetId,
      ownedUrl,
      scale,
      pos: { ...(pos || { preset: 'center', x: 0.5, y: 0.5 }) },
    };
    renderCardsUI();
    scheduleSaveProject();
    if (!isPreviewing) redrawIdle();
    return true;
  }).catch(() => {
    if (ownedUrl) revokeOwnedUrl(url);
    setStatus(`Could not load image ${name || ''}.`.replace(' .', '.'));
    return false;
  });
}

async function restoreCardImage(card, saved) {
  const media = await resolveSavedMedia(saved);
  if (!media) return;
  const ok = await attachCardImageSource(card, { url: media.url, name: saved.name, assetId: media.assetId }, {
    scale: saved.scale ?? 65,
    pos: saved.pos,
  });
  if (!ok || !media.inline) return;
  const asset = await adoptIntoLibrary(saved.dataUrl, saved.name, 'image');
  if (asset && card.image?.url === saved.dataUrl) {
    card.image.assetId = asset.id;
    scheduleSaveProject();
  }
}

function attachAudioSource({ url, name, assetId = null, ext = '', ownedUrl = false }, { restored = false } = {}) {
  revokeOwnedUrl(audioObjectUrl);
  audioObjectUrl = ownedUrl ? url : null;
  audioSource = { assetId, name: name || 'audio', ext };
  audioPlayer.src = url;
  audioPlayer.load();
  syncAudioUi(name, { restored });
  scheduleSaveProject(true);
}

async function restoreAudio(saved) {
  const media = await resolveSavedMedia(saved);
  if (!media) return;
  attachAudioSource({ url: media.url, name: saved.name, assetId: media.assetId, ext: saved.ext }, { restored: true });
  if (!media.inline) return;
  const asset = await adoptIntoLibrary(saved.dataUrl, saved.name, 'audio');
  if (asset && audioPlayer.getAttribute('src') === saved.dataUrl) {
    audioSource = { assetId: asset.id, name: saved.name || asset.name, ext: asset.ext };
    scheduleSaveProject();
  }
}

function attachBackgroundSource({ url, name, type, assetId = null, ownedUrl = false }, { restored = false } = {}) {
  return new Promise((resolve) => {
    const meta = { assetId, name: name || 'background', ownedUrl };
    if (type === 'image') {
      const img = new Image();
      img.onload = () => {
        if (bg.ownedUrl && bg.url !== url) revokeOwnedUrl(bg.url);
        bg = { type: 'image', url, el: img, ...meta };
        syncBgVideoControls();
        syncBgUi(name, { restored });
        refreshCanvasFromSettings();
        scheduleSaveProject(true);
        resolve(true);
      };
      img.onerror = () => {
        setStatus('Could not load background image.');
        resolve(false);
      };
      img.src = url;
      return;
    }
    if (bg.ownedUrl && bg.url !== url) revokeOwnedUrl(bg.url);
    const vid = document.createElement('video');
    vid.src = url;
    vid.playsInline = true;
    vid.preload = 'auto';
    attachBackgroundVideo(vid, url, name, { restored, meta, onDone: resolve });
  });
}

async function restoreBackground(saved) {
  const media = await resolveSavedMedia(saved);
  if (!media) return;
  const ok = await attachBackgroundSource({ url: media.url, name: saved.name, type: saved.type, assetId: media.assetId }, { restored: true });
  if (!ok || !media.inline) return;
  const asset = await adoptIntoLibrary(saved.dataUrl, saved.name, 'background');
  if (asset && bg.url === saved.dataUrl) {
    bg.assetId = asset.id;
    scheduleSaveProject();
  }
}

async function applyProjectData(data, { mode = 'draft' } = {}) {
  if (!data?.cards?.length) return false;

  const isTemplate = mode === 'template';
  const hasAudio = savedMediaPresent(data.audio);
  const hasBackground = savedMediaPresent(data.background);
  const applyAudio = isTemplate ? hasAudio : true;
  const applyBackground = isTemplate ? hasBackground : true;
  const applyBgSettings = isTemplate ? hasBackground : true;
  const applyOutput = !isTemplate;

  isRestoringProject = true;
  try {
    cards.forEach(revokeCardImage);
    cards = data.cards.map((c) => ({
      text: c.text || '',
      duration: Number(c.duration) || 2,
      pos: { ...(c.pos || { preset: 'center', x: 0.5, y: 0.5, dvd: false }) },
      fontFamily: c.fontFamily,
      fontSize: c.fontSize,
      image: null,
    }));

    applyTextSettingsFromStorage(data.settings);
    applyColorSettingsFromStorage(data.settings);
    if (applyBgSettings) applyBgSettingsFromStorage(data.settings);
    if (applyOutput) applyOutputSettingsFromStorage(data.settings);
    initFontResolutionTracking();
    syncBgVideoControls();

    // Anything loaded (draft, template, import) starts with every card collapsed; the preview
    // still shows the card that was last being edited.
    const last = Number.isFinite(data.lastSelectedCardIndex) ? data.lastSelectedCardIndex : data.selectedCardIndex;
    selectedCardIndex = null;
    lastSelectedCardIndex = Number.isFinite(last) && last >= 0 && last < cards.length ? last : 0;

    data.cards.forEach((c, i) => {
      if (savedMediaPresent(c.image)) restoreCardImage(cards[i], c.image);
    });

    if (applyBackground) {
      if (hasBackground) {
        if (bg.type !== 'none') clearBackground({ skipSave: true });
        restoreBackground(data.background);
      } else if (!isTemplate) {
        clearBackground({ skipSave: true });
      }
    } else {
      syncBgUi();
    }

    if (applyAudio) {
      clearAudio({ skipSave: true });
      if (hasAudio) restoreAudio(data.audio);
    }

    if (!isTemplate) artworkUi?.restore(data.artwork).then(syncOptionTabDots);

    renderCardsUI();
    updateMeta();
    updateActionButtons();
    if (!isPreviewing) refreshEditView();
    return true;
  } catch (err) {
    console.warn('Could not apply project', err);
    return false;
  } finally {
    isRestoringProject = false;
  }
}

async function loadProjectFromStorage() {
  let data = null;
  try { data = await storage.getDraft(); } catch {}
  if (!data) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        data = JSON.parse(raw);
        if (data?.cards?.length) {
          await storage.setDraft(data);
          localStorage.removeItem(STORAGE_KEY);
        }
      } catch {}
    }
  }
  if (!data?.cards?.length) return false;
  return applyProjectData(data, { mode: 'draft' });
}

function closeCanvasTextEdit(commit = true) {
  if (!canvasTextEditEl) return;
  const idx = canvasTextEditCardIdx;
  if (commit && idx != null && cards[idx]) {
    cards[idx].text = canvasTextEditEl.value;
    const wrap = cardsEl.querySelector(`[data-card-index="${idx}"]`);
    const ta = wrap?.querySelector('textarea[data-field="text"]');
    if (ta) {
      ta.value = cards[idx].text;
      autosizeTA(ta);
    }
    scheduleSaveProject();
  }
  canvasTextEditEl.remove();
  canvasTextEditEl = null;
  canvasTextEditCardIdx = null;
  if (!isPreviewing) refreshEditView();
}

function openCanvasTextEdit(cardIdx) {
  if (isPreviewing || !cards[cardIdx]) return;
  if (isShowingExportResult()) returnToEditor();
  closeCanvasTextEdit(true);

  const card = cards[cardIdx];
  const { w, h } = getSettings();
  const style = getCardTextStyle(card);
  const tr = getTextRect(card, w, h, style);
  if (!tr) return;

  const wrap = previewFrame || canvas.parentElement;
  if (!wrap) return;

  const canvasRect = canvas.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  const scaleX = canvasRect.width / w;
  const scaleY = canvasRect.height / h;

  const pos = getCardPos(card);
  let align = 'center';
  let vAlign = 'middle';
  if (pos.preset !== 'custom') {
    const anchor = presetToAnchor(pos.preset);
    align = anchor.align;
    vAlign = anchor.v;
  }

  const ta = document.createElement('textarea');
  ta.className = 'canvasTextEdit';
  ta.value = card.text || '';
  ta.spellcheck = false;
  ta.style.textAlign = align;

  const border = 4; // 2px border each side (box-sizing: border-box)
  const padX = 12;
  const padY = 10;
  const fontSize = Math.max(14, (style.fontSize || 48) * scaleY);
  const lineH = fontSize * 1.18;
  const contentW = tr.w * scaleX;
  const contentH = tr.h * scaleY;
  // Inner width must be >= canvas text width or the last word wraps early
  const wrapSlop = 18;
  const innerW = contentW + wrapSlop;
  const minOuterW = Math.max(240, Math.min(canvasRect.width * 0.5, 440));
  const width = Math.max(minOuterW, innerW + padX * 2 + border);
  // Extra line of height so a wrap (or font metric mismatch) doesn't clip
  const innerH = contentH + lineH;
  const height = Math.max(innerH + padY * 2 + border, lineH * 2 + padY * 2 + border, 72);

  const textLeft = canvasRect.left - wrapRect.left + tr.left * scaleX;
  const textTop = canvasRect.top - wrapRect.top + tr.top * scaleY;
  const textRight = textLeft + contentW;
  const textBottom = textTop + contentH;
  const textCenterX = textLeft + contentW / 2;

  let left;
  if (align === 'left') left = textLeft - padX;
  else if (align === 'right') left = textRight + padX - width;
  else left = textCenterX - width / 2;

  // Pin first line to the canvas text top (avoids "half visible" from vertical centering)
  let top = textTop - padY;
  if (vAlign === 'bottom') top = textBottom + padY - height;

  left = clamp(left, 6, Math.max(6, wrapRect.width - width - 6));
  top = clamp(top, 6, Math.max(6, wrapRect.height - height - 6));

  ta.style.left = `${left}px`;
  ta.style.top = `${top}px`;
  ta.style.width = `${width}px`;
  ta.style.height = `${height}px`;
  ta.style.fontSize = `${fontSize}px`;
  ta.style.lineHeight = '1.18';
  ta.style.padding = `${padY}px ${padX}px`;
  ta.style.minWidth = `${Math.min(240, width)}px`;
  ta.style.minHeight = `${Math.min(72, height)}px`;
  ta.style.boxSizing = 'border-box';

  ta.addEventListener('input', () => {
    card.text = ta.value;
    const cardTa = cardsEl.querySelector(`[data-card-index="${cardIdx}"] textarea[data-field="text"]`);
    if (cardTa) {
      cardTa.value = ta.value;
      autosizeTA(cardTa);
    }
    // Grow if content wraps taller than the box
    const need = ta.scrollHeight;
    if (need > ta.clientHeight + 1) {
      const nextH = Math.min(need + 2, wrapRect.height - 12);
      ta.style.height = `${nextH}px`;
    }
    scheduleSaveProject();
  });

  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeCanvasTextEdit(true);
    }
  });

  ta.addEventListener('blur', () => {
    setTimeout(() => closeCanvasTextEdit(true), 0);
  });

  wrap.appendChild(ta);
  canvasTextEditEl = ta;
  canvasTextEditCardIdx = cardIdx;
  refreshEditView();
  // If font metrics still wrap, grow once after layout
  requestAnimationFrame(() => {
    if (canvasTextEditEl !== ta) return;
    const need = ta.scrollHeight;
    if (need > ta.clientHeight + 1) {
      ta.style.height = `${Math.min(need + 2, wrapRect.height - 12)}px`;
    }
  });
  ta.focus();
  ta.select();
}

function getCardPos(card) {
  const p = card?.pos || {};
  return {
    preset: p.preset || 'center',
    x: typeof p.x === 'number' ? p.x : 0.5,
    y: typeof p.y === 'number' ? p.y : 0.5,
    dvd: typeof p.dvd === 'boolean' ? p.dvd : false,
  };
}

function presetToAnchor(preset) {
  switch (preset) {
    case 'top-left':     return { ax: 0.08, ay: 0.12, align: 'left',  v: 'top' };
    case 'top':          return { ax: 0.50, ay: 0.12, align: 'center',v: 'top' };
    case 'top-right':    return { ax: 0.92, ay: 0.12, align: 'right', v: 'top' };
    case 'left':         return { ax: 0.08, ay: 0.50, align: 'left',  v: 'middle' };
    case 'center':       return { ax: 0.50, ay: 0.50, align: 'center',v: 'middle' };
    case 'right':        return { ax: 0.92, ay: 0.50, align: 'right', v: 'middle' };
    case 'bottom-left':  return { ax: 0.08, ay: 0.88, align: 'left',  v: 'bottom' };
    case 'bottom':       return { ax: 0.50, ay: 0.88, align: 'center',v: 'bottom' };
    case 'bottom-right': return { ax: 0.92, ay: 0.88, align: 'right', v: 'bottom' };
    default:             return { ax: 0.50, ay: 0.50, align: 'center',v: 'middle' };
  }
}

function applyPresetToPos(pos, preset) {
  if (preset === 'custom') {
    pos.preset = 'custom';
    return;
  }
  const a = presetToAnchor(preset);
  pos.preset = preset;
  pos.x = a.ax;
  pos.y = a.ay;
}

function getImagePos(card) {
  const p = card?.image?.pos || {};
  return {
    preset: p.preset || 'center',
    x: typeof p.x === 'number' ? p.x : 0.5,
    y: typeof p.y === 'number' ? p.y : 0.5,
  };
}

function getImageScalePct(card) {
  return clamp(Number(card?.image?.scale ?? 65), 10, 100);
}

function getEditTimeForCard(idx) {
  let t = 0;
  for (let i = 0; i < idx; i++) t += Number(cards[i].duration) || 0;
  return t + 0.05;
}

function getIdlePreviewCardIndex() {
  if (selectedCardIndex != null && cards[selectedCardIndex]) return selectedCardIndex;
  if (
    lastSelectedCardIndex != null &&
    lastSelectedCardIndex >= 0 &&
    lastSelectedCardIndex < cards.length
  ) return lastSelectedCardIndex;
  return cards.length ? 0 : -1;
}

function getIdlePreviewTime() {
  const idx = getIdlePreviewCardIndex();
  return idx < 0 ? 0 : getEditTimeForCard(idx);
}

function adjustCardIndexAfterRemoval(idx, removedAt) {
  if (idx == null) return null;
  if (!cards.length) return null;
  if (idx >= cards.length) return cards.length - 1;
  if (removedAt < idx) return idx - 1;
  return idx;
}

function adjustCardIndexAfterReorder(idx, fromIdx, toIdx) {
  if (idx == null) return null;
  if (idx === fromIdx) return toIdx;
  if (fromIdx < idx && toIdx >= idx) return idx - 1;
  if (fromIdx > idx && toIdx <= idx) return idx + 1;
  return idx;
}

function deselectCard() {
  if (selectedCardIndex == null) return;
  lastSelectedCardIndex = selectedCardIndex;
  selectedCardIndex = null;
  editDrag = null;
  snapGuides = { vertical: null, horizontal: null };
  renderCardsUI();
  if (!isPreviewing) {
    if (isShowingExportResult()) returnToEditor();
    refreshEditView();
    setStatus('Ready. Click a card to edit.');
  }
}

function setSelectedCard(idx, { rebuild = true } = {}) {
  if (!Number.isFinite(idx) || idx < 0 || idx >= cards.length) return;
  if (isShowingExportResult()) returnToEditor();
  const changed = selectedCardIndex !== idx;
  selectedCardIndex = idx;
  lastSelectedCardIndex = idx;
  scheduleSaveProject();
  if (rebuild) {
    renderCardsUI();
  } else if (changed && cardsEl) {
    cardsEl.querySelectorAll('.cardItem').forEach((el) => {
      const i = Number(el.dataset.cardIndex);
      el.classList.toggle('cardItem-selected', i === idx);
    });
  }
  if (!isPreviewing) {
    refreshEditView();
    setStatus(`Editing card ${idx + 1}. Drag text or image in the preview.`);
  }
}

function refreshEditView() {
  if (isPreviewing) return;
  canvas.classList.remove('editMode');
  if (selectedCardIndex == null || !cards[selectedCardIndex]) {
    drawFrame(getIdlePreviewTime());
    return;
  }
  canvas.classList.add('editMode');
  drawFrame(getEditTimeForCard(selectedCardIndex));
}

// Global DVD bounce state
const dvdState = {
  init: false,
  x: 0, y: 0,
  vx: 240, vy: 185,
  lastT: 0,
  lastWasDvd: false,
};

// Background state
let bg = { type: 'none', url: null, el: null };

function drawCoverOrContain(mediaW, mediaH, canvasW, canvasH, mode) {
  const scale = (mode === 'contain')
    ? Math.min(canvasW / mediaW, canvasH / mediaH)
    : Math.max(canvasW / mediaW, canvasH / mediaH);

  const w = mediaW * scale;
  const h = mediaH * scale;
  const x = (canvasW - w) / 2;
  const y = (canvasH - h) / 2;
  return { x, y, w, h };
}

function getBgOpacity01() {
  const v = Number(bgDimEl?.value ?? 0);
  return clamp(v / 100, 0, 1);
}

// Card timeline (populated on load via loadExampleCards)
let cards = [];

let isPreviewing = false;
let isExporting = false;
let rafId = null;
let previewStartMs = 0;
let selectedCardIndex = null;
let lastSelectedCardIndex = 0;
let editDrag = null;
let snapGuides = { vertical: null, horizontal: null };

const SNAP_THRESHOLD_RATIO = 1 / 120;

let ffmpeg = null;
let ffmpegLoaded = false;

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

/** Suggested on-screen time from text length (~145 wpm, AS-style pacing). */
function suggestCardDuration(card) {
  const text = (card?.text || '').trim();
  if (!text) return card?.image?.el ? 3.0 : 2.0;

  const words = text.split(/\s+/).filter(Boolean).length;
  const chars = text.length;
  const fromWords = (words / 145) * 60;
  const fromChars = chars / 14;
  let seconds = Math.max(fromWords, fromChars) + 0.5;
  if (card?.image?.el) seconds += 0.75;
  seconds = clamp(seconds, 2.0, 8.0);
  return Math.round(seconds * 2) / 2;
}

function setStatus(msg) { statusLine.textContent = msg; }

function log(msg) {
  if (!logEl) return;
  logEl.textContent = (logEl.textContent + msg + '\n').slice(-6000);
  logEl.scrollTop = logEl.scrollHeight;
}

function setProgress(p01) {
  const v = clamp(p01, 0, 1);
  progressBar.style.width = (v * 100).toFixed(1) + '%';
}

function isShowingExportResult() {
  return !!(resultVideo && resultVideo.style.display !== 'none' && resultVideo.src);
}

function returnToEditor({ status } = {}) {
  if (resultVideo) {
    try { resultVideo.pause(); } catch {}
    resultVideo.removeAttribute('src');
    try { resultVideo.load(); } catch {}
    resultVideo.style.display = 'none';
  }
  if (exportResultUrl) {
    try { URL.revokeObjectURL(exportResultUrl); } catch {}
    exportResultUrl = null;
  }
  if (downloadLink) {
    downloadLink.removeAttribute('href');
  }
  canvas.style.display = 'block';
  if (btnBackToEditor) btnBackToEditor.hidden = true;
  if (stageTitle) stageTitle.textContent = 'Preview';
  if (stageSummary) stageSummary.textContent = STAGE_SUMMARY_PREVIEW;
  if (!isPreviewing) refreshEditView();
  if (status != null) setStatus(status);
}

function showExportResult(url) {
  if (exportResultUrl && exportResultUrl !== url) {
    try { URL.revokeObjectURL(exportResultUrl); } catch {}
  }
  exportResultUrl = url;
  canvas.style.display = 'none';
  resultVideo.src = url;
  resultVideo.style.display = 'block';
  if (btnBackToEditor) btnBackToEditor.hidden = false;
  if (stageTitle) stageTitle.textContent = 'Exported video';
  if (stageSummary) stageSummary.textContent = STAGE_SUMMARY_EXPORTED;
}

btnBackToEditor?.addEventListener('click', () => {
  returnToEditor({ status: 'Back to editor. Click a card to keep editing.' });
});

function getSettings() {
  const [w, h] = resolutionSel.value.split('x').map(n => parseInt(n, 10));
  const fps = parseInt(fpsSel.value, 10);
  const fontFamily = fontFamilyEl?.value.trim() || DEFAULT_FONT_STACK;
  const fontSize = clamp(parseInt(fontSizeEl.value, 10) || 96, 12, 200);
  const enableFade = !!enableFadeEl.checked;
  const enableGrain = !!enableGrainEl.checked;
  return { w, h, fps, fontFamily, fontSize, enableFade, enableGrain };
}

function getDefaultTextStyle() {
  const fontFamily = fontFamilyEl?.value.trim() || DEFAULT_FONT_STACK;
  const fontSize = clamp(parseInt(fontSizeEl.value, 10) || 96, 12, 200);
  return { fontFamily, fontSize };
}

function getCardTextStyle(card) {
  const defaults = getDefaultTextStyle();
  const family = (card?.fontFamily || '').trim();
  const size = Number(card?.fontSize);
  return {
    fontFamily: family || defaults.fontFamily,
    fontSize: Number.isFinite(size) && size > 0
      ? clamp(size, 12, 200)
      : defaults.fontSize,
  };
}

function cardUsesCustomTextStyle(card) {
  const family = (card?.fontFamily || '').trim();
  const size = Number(card?.fontSize);
  return !!family || (Number.isFinite(size) && size > 0);
}

function scaleFontSizeValue(size, oldH, newH) {
  if (!Number.isFinite(size) || size <= 0 || oldH <= 0 || newH === oldH) return size;
  return clamp(Math.round(size * (newH / oldH)), 12, 200);
}

function parseResolution(value) {
  const [w, h] = (value || resolutionSel?.value || '1920x1080').split('x').map(n => parseInt(n, 10));
  return { w, h };
}

let lastResolutionForFont = null;

function initFontResolutionTracking() {
  lastResolutionForFont = parseResolution(resolutionSel?.value);
}

function scaleFontSizeOnResolutionChange() {
  const newRes = parseResolution(resolutionSel?.value);
  if (!fontSizeEl) {
    lastResolutionForFont = newRes;
    return;
  }
  if (lastResolutionForFont) {
    const oldH = lastResolutionForFont.h;
    const newH = newRes.h;
    if (oldH > 0 && newH !== oldH) {
      const current = parseInt(fontSizeEl.value, 10) || 96;
      fontSizeEl.value = String(scaleFontSizeValue(current, oldH, newH));
      for (const card of cards) {
        const size = Number(card?.fontSize);
        if (Number.isFinite(size) && size > 0) {
          card.fontSize = scaleFontSizeValue(size, oldH, newH);
        }
      }
      renderCardsUI();
    }
  }
  lastResolutionForFont = newRes;
}

function totalDuration() {
  return cards.reduce((sum, c) => sum + (Number(c.duration) || 0), 0);
}

function updateMeta() {
  metaDuration.textContent = totalDuration().toFixed(2) + 's';
}

function escapeText(s) {
  return (s || '').replace(/[\u2028\u2029]/g, ' ');
}

function wrapText(ctx2, text, maxWidth) {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = line + ' ' + words[i];
    if (ctx2.measureText(test).width <= maxWidth) line = test;
    else { lines.push(line); line = words[i]; }
  }
  lines.push(line);
  return lines;
}

function computeActiveCard(t) {
  let acc = 0;
  for (let i = 0; i < cards.length; i++) {
    const d = Number(cards[i].duration) || 0;
    if (t < acc + d) return { idx: i, localT: t - acc, start: acc, end: acc + d, dur: d, card: cards[i] };
    acc += d;
  }
  return null;
}

function refreshCanvasFromSettings() {
  artworkUi?.render();
  if (isShowingExportResult()) returnToEditor();
  if (isPreviewing) {
    const t = clamp((performance.now() - previewStartMs) / 1000, 0, totalDuration());
    drawFrame(t);
  } else {
    redrawIdle();
  }
}

function drawGrain(w, h) {
  const count = Math.round((w * h) / 520);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const lum = 125 + Math.floor(Math.random() * 95);
    const a = 0.11 + Math.random() * 0.24;
    const s = Math.random() * 2.6 + 0.8;
    ctx.fillStyle = `rgba(${lum},${lum},${lum},${a})`;
    ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}

function shouldBgVideoPlay() {
  return isPreviewing || isExporting;
}

function pauseBgVideoForIdle() {
  if (bg.type !== 'video' || !bg.el || shouldBgVideoPlay()) return;
  const vid = bg.el;
  try {
    if (!vid.paused) vid.pause();
    if (vid.currentTime !== 0) vid.currentTime = 0;
  } catch {}
}

function drawFrame(tSeconds) {
  const { w, h, enableFade, enableGrain } = getSettings();

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const colors = getColors();
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, w, h);

  const fitMode = bgFitEl?.value || 'cover';

  if (bg.type === 'image' && bg.el) {
    const img = bg.el;
    const r = drawCoverOrContain(img.naturalWidth || w, img.naturalHeight || h, w, h, fitMode);
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
  } else if (bg.type === 'video' && bg.el) {
    const vid = bg.el;
    if (shouldBgVideoPlay()) {
      if (vid.paused) { try { vid.play(); } catch {} }
    } else {
      pauseBgVideoForIdle();
    }
    const r = drawCoverOrContain(vid.videoWidth || w, vid.videoHeight || h, w, h, fitMode);
    try { ctx.drawImage(vid, r.x, r.y, r.w, r.h); } catch {}
  }

  if (bg.type !== 'none') {
    const dim = getBgOpacity01();
    if (dim > 0) {
      ctx.save();
      ctx.fillStyle = hexToRgba(colors.background, dim);
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  const active = computeActiveCard(tSeconds);
  if (!active) return;

  const card = active.card;
  const contentAlpha = getCardContentAlpha(active, tSeconds, enableFade);

  if (card.image?.el) {
    drawCardImage(card, w, h, contentAlpha);
  }

  const text = escapeText(card.text || '').trim();
  const editingThis = canvasTextEditCardIdx === active.idx;

  if (!text) {
    drawEditChrome(card, w, h);
    if (enableGrain) drawGrain(w, h);
    return;
  }

  const textStyle = getCardTextStyle(card);
  if (!editingThis) {
    drawCardText(card, w, h, contentAlpha, { ...textStyle, tSeconds, active });
  }
  drawEditChrome(card, w, h);
  if (enableGrain) drawGrain(w, h);
}

function measureTextBlock(card, w, h, fontFamily, fontSize) {
  const text = escapeText(card.text || '').trim();
  if (!text) return null;

  const weight = 700;
  const lineHeight = 1.18;
  const maxWidth = w * 0.90;

  ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
  let lines = wrapText(ctx, text, maxWidth);
  let size = fontSize;

  for (let tries = 0; tries < 12; tries++) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    lines = wrapText(ctx, text, maxWidth);
    const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
    if (widest <= maxWidth) break;
    size -= 6;
    if (size < 18) break;
  }

  ctx.font = `${weight} ${size}px ${fontFamily}`;
  const blockW = Math.max(...lines.map(l => ctx.measureText(l).width));
  const blockH = lines.length * size * lineHeight;
  return { lines, size, lineHeight, blockW, blockH, weight };
}

function getTextRect(card, w, h, settings) {
  const block = measureTextBlock(card, w, h, settings.fontFamily, settings.fontSize);
  if (!block) return null;
  const pos = getCardPos(card);
  if (pos.dvd) return null;

  let left, top, anchorX;
  if (pos.preset === 'custom') {
    anchorX = pos.x * w;
    left = anchorX - block.blockW / 2;
    top = pos.y * h - block.blockH / 2;
  } else {
    const anchor = presetToAnchor(pos.preset);
    anchorX = anchor.ax * w;
    if (anchor.align === 'left') left = anchorX;
    else if (anchor.align === 'right') left = anchorX - block.blockW;
    else left = anchorX - block.blockW / 2;

    if (anchor.v === 'top') top = anchor.ay * h;
    else if (anchor.v === 'bottom') top = anchor.ay * h - block.blockH;
    else top = anchor.ay * h - block.blockH / 2;
  }

  return { left, top, w: block.blockW, h: block.blockH, block, anchorX };
}

function drawCardText(card, w, h, contentAlpha, settings) {
  const { fontFamily, fontSize, tSeconds = 0, active = null } = settings;
  const block = measureTextBlock(card, w, h, fontFamily, fontSize);
  if (!block) return;

  const pos = getCardPos(card);
  const dvdOn = !!pos.dvd;

  ctx.fillStyle = getColors().text;
  ctx.font = `${block.weight} ${block.size}px ${fontFamily}`;

  if (dvdOn) {
    const margin = Math.max(12, Math.round(block.size * 0.25));
    const maxX = Math.max(1, w - block.blockW - margin * 2);
    const maxY = Math.max(1, h - block.blockH - margin * 2);

    if (!dvdState.init || !dvdState.lastWasDvd) {
      dvdState.init = true;
      dvdState.x = maxX * 0.5;
      dvdState.y = maxY * 0.5;
      dvdState.vx = 240;
      dvdState.vy = 185;
      dvdState.lastT = tSeconds;
    }

    let dt = tSeconds - dvdState.lastT;
    dt = clamp(dt, 0, 0.05);

    dvdState.x += dvdState.vx * dt;
    dvdState.y += dvdState.vy * dt;

    if (dvdState.x <= 0) { dvdState.x = 0; dvdState.vx = Math.abs(dvdState.vx); }
    else if (dvdState.x >= maxX) { dvdState.x = maxX; dvdState.vx = -Math.abs(dvdState.vx); }

    if (dvdState.y <= 0) { dvdState.y = 0; dvdState.vy = Math.abs(dvdState.vy); }
    else if (dvdState.y >= maxY) { dvdState.y = maxY; dvdState.vy = -Math.abs(dvdState.vy); }

    dvdState.lastT = tSeconds;
    dvdState.lastWasDvd = true;

    const xLeft = margin + dvdState.x;
    let y = margin + dvdState.y + (block.size * block.lineHeight / 2);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = contentAlpha;

    for (const line of block.lines) {
      ctx.fillText(line, xLeft, y);
      y += block.size * block.lineHeight;
    }
    ctx.globalAlpha = 1;
    return;
  }

  dvdState.lastWasDvd = false;

  const rect = getTextRect(card, w, h, settings);
  if (!rect) return;

  const pos2 = getCardPos(card);
  if (pos2.preset === 'custom') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let y = rect.top + (block.size * block.lineHeight / 2);
    ctx.globalAlpha = contentAlpha;
    for (const line of block.lines) {
      ctx.fillText(line, rect.anchorX, y);
      y += block.size * block.lineHeight;
    }
  } else {
    const anchor = presetToAnchor(pos2.preset);
    ctx.textAlign = anchor.align;
    ctx.textBaseline = 'middle';
    let y = rect.top + (block.size * block.lineHeight / 2);
    const x = anchor.align === 'left' ? rect.left : anchor.align === 'right' ? rect.left + rect.w : rect.anchorX;
    ctx.globalAlpha = contentAlpha;
    for (const line of block.lines) {
      ctx.fillText(line, x, y);
      y += block.size * block.lineHeight;
    }
  }

  ctx.globalAlpha = 1;
}

function drawEditChrome(card, w, h) {
  if (isPreviewing || selectedCardIndex == null) return;
  const idx = cards.indexOf(card);
  if (idx !== selectedCardIndex) return;

  const settings = getCardTextStyle(card);
  const lineW = Math.max(2, w / 540);
  const handle = Math.max(12, w / 100);

  const ir = computeImageRect(card, w, h);
  if (ir) {
    ctx.save();
    ctx.strokeStyle = 'rgba(90,170,255,0.95)';
    ctx.lineWidth = lineW;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(ir.x, ir.y, ir.w, ir.h);
    ctx.fillStyle = 'rgba(90,170,255,0.95)';
    ctx.fillRect(ir.x + ir.w - handle, ir.y + ir.h - handle, handle, handle);
    ctx.restore();
  }

  const tr = getTextRect(card, w, h, settings);
  if (tr && canvasTextEditCardIdx !== selectedCardIndex) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,210,80,0.95)';
    ctx.lineWidth = lineW;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(tr.left, tr.top, tr.w, tr.h);
    ctx.restore();
  }

  drawSnapGuides(w, h);
}

function drawSnapGuides(w, h) {
  if (snapGuides.vertical == null && snapGuides.horizontal == null) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(120,255,180,0.9)';
  ctx.lineWidth = Math.max(1.5, w / 720);
  ctx.setLineDash([8, 8]);
  if (snapGuides.vertical != null) {
    ctx.beginPath();
    ctx.moveTo(snapGuides.vertical, 0);
    ctx.lineTo(snapGuides.vertical, h);
    ctx.stroke();
  }
  if (snapGuides.horizontal != null) {
    ctx.beginPath();
    ctx.moveTo(0, snapGuides.horizontal);
    ctx.lineTo(w, snapGuides.horizontal);
    ctx.stroke();
  }
  ctx.restore();
}

function getAlignmentTargets(card, w, h, excludeKind) {
  const xs = [w * 0.5];
  const ys = [h * 0.5];

  if (excludeKind !== 'text') {
    const tr = getTextRect(card, w, h, getCardTextStyle(card));
    if (tr) {
      xs.push(tr.left + tr.w / 2);
      ys.push(tr.top + tr.h / 2);
    }
  }
  if (excludeKind !== 'image') {
    const ir = computeImageRect(card, w, h);
    if (ir) {
      xs.push(ir.cx);
      ys.push(ir.cy);
    }
  }

  return { xs, ys };
}

function snapAxis(value, targets, threshold) {
  let best = { value, snapped: false, dist: threshold + 1 };
  for (const t of targets) {
    const dist = Math.abs(value - t);
    if (dist <= threshold && dist < best.dist) {
      best = { value: t, snapped: true, dist };
    }
  }
  return best;
}

function applySnapToCenter(cx, cy, card, w, h, excludeKind) {
  const threshold = Math.max(10, w * SNAP_THRESHOLD_RATIO);
  const { xs, ys } = getAlignmentTargets(card, w, h, excludeKind);
  const sx = snapAxis(cx, xs, threshold);
  const sy = snapAxis(cy, ys, threshold);
  snapGuides = {
    vertical: sx.snapped ? sx.value : null,
    horizontal: sy.snapped ? sy.value : null,
  };
  return { cx: sx.value, cy: sy.value };
}

function computeImageRect(card, w, h) {
  const img = card?.image?.el;
  if (!img) return null;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return null;

  const scalePct = getImageScalePct(card) / 100;
  const maxW = w * 0.85;
  const maxH = h * 0.85;
  const base = Math.min(maxW / iw, maxH / ih, 1);
  const dw = iw * base * scalePct;
  const dh = ih * base * scalePct;

  const ip = getImagePos(card);
  const cx = ip.x * w;
  const cy = ip.y * h;
  return { x: cx - dw / 2, y: cy - dh / 2, w: dw, h: dh, cx, cy };
}

function drawCardImage(card, w, h, alpha) {
  const r = computeImageRect(card, w, h);
  if (!r) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(card.image.el, r.x, r.y, r.w, r.h);
  ctx.restore();
}

function hitTestEdit(px, py, card, w, h) {
  const settings = getCardTextStyle(card);
  const handle = Math.max(12, w / 100);
  const ir = computeImageRect(card, w, h);

  if (ir) {
    const hx = ir.x + ir.w - handle;
    const hy = ir.y + ir.h - handle;
    if (px >= hx && px <= hx + handle && py >= hy && py <= hy + handle) {
      return { kind: 'image', mode: 'scale' };
    }
    if (px >= ir.x && px <= ir.x + ir.w && py >= ir.y && py <= ir.y + ir.h) {
      return { kind: 'image', mode: 'move' };
    }
  }

  const tr = getTextRect(card, w, h, settings);
  if (tr && px >= tr.left && px <= tr.left + tr.w && py >= tr.top && py <= tr.top + tr.h) {
    return { kind: 'text', mode: 'move' };
  }

  return null;
}

function canvasPointFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

function syncCardControlsFromData(idx) {
  const wrap = cardsEl.querySelector(`[data-card-index="${idx}"]`);
  if (!wrap) return;
  const card = cards[idx];
  ensureCardDefaults(card);

  const textPreset = wrap.querySelector('[data-field="text-preset"]');
  const imagePreset = wrap.querySelector('[data-field="image-preset"]');
  const imageScale = wrap.querySelector('[data-field="image-scale"]');
  const imageScaleVal = wrap.querySelector('[data-field="image-scale-val"]');

  if (textPreset) textPreset.value = card.pos.preset;
  if (imagePreset && card.image?.el) imagePreset.value = getImagePos(card).preset;
  if (imageScale && card.image?.el) {
    imageScale.value = String(getImageScalePct(card));
    if (imageScaleVal) imageScaleVal.textContent = `${getImageScalePct(card)}%`;
  }
}

function setupCanvasEditHandlers() {
  canvas.addEventListener('dblclick', (e) => {
    if (isPreviewing) return;
    const idx = selectedCardIndex ?? getIdlePreviewCardIndex();
    if (idx < 0 || !cards[idx]) return;
    const { w, h } = getSettings();
    const p = canvasPointFromEvent(e);
    const hit = hitTestEdit(p.x, p.y, cards[idx], w, h);
    if (hit?.kind === 'text') {
      e.preventDefault();
      if (selectedCardIndex == null) setSelectedCard(idx);
      openCanvasTextEdit(idx);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (isPreviewing) return;

    const { w, h } = getSettings();
    const p = canvasPointFromEvent(e);

    if (selectedCardIndex == null) {
      const idx = getIdlePreviewCardIndex();
      if (idx < 0) return;
      const card = cards[idx];
      const hit = hitTestEdit(p.x, p.y, card, w, h);
      if (hit) {
        setSelectedCard(idx);
        setStatus(`Editing card ${idx + 1}. Double-click text to edit in preview.`);
      }
      return;
    }

    const card = cards[selectedCardIndex];
    if (!card) return;

    const hit = hitTestEdit(p.x, p.y, card, w, h);
    if (!hit) {
      deselectCard();
      return;
    }

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);

    if (hit.kind === 'image' && hit.mode === 'scale') {
      const ir = computeImageRect(card, w, h);
      editDrag = {
        kind: 'image',
        mode: 'scale',
        startX: p.x,
        startY: p.y,
        startScale: getImageScalePct(card),
        startDist: Math.max(40, Math.hypot(p.x - ir.cx, p.y - ir.cy)),
      };
    } else if (hit.kind === 'image') {
      const ip = getImagePos(card);
      editDrag = {
        kind: 'image',
        mode: 'move',
        startX: p.x,
        startY: p.y,
        origX: ip.x,
        origY: ip.y,
      };
    } else {
      const pos = getCardPos(card);
      const settings = getCardTextStyle(card);
      let origX = pos.x;
      let origY = pos.y;
      const tr = getTextRect(card, w, h, settings);
      if (tr && pos.preset !== 'custom') {
        origX = (tr.left + tr.w / 2) / w;
        origY = (tr.top + tr.h / 2) / h;
      }
      editDrag = {
        kind: 'text',
        mode: 'move',
        startX: p.x,
        startY: p.y,
        origX,
        origY,
      };
    }
    snapGuides = { vertical: null, horizontal: null };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!editDrag || selectedCardIndex == null) return;
    const card = cards[selectedCardIndex];
    if (!card) return;

    const { w, h } = getSettings();
    const p = canvasPointFromEvent(e);

    if (editDrag.kind === 'image' && editDrag.mode === 'scale') {
      const ir = computeImageRect(card, w, h);
      const dist = Math.max(40, Math.hypot(p.x - ir.cx, p.y - ir.cy));
      const factor = dist / editDrag.startDist;
      card.image.scale = clamp(Math.round(editDrag.startScale * factor), 10, 100);
      syncCardControlsFromData(selectedCardIndex);
      snapGuides = { vertical: null, horizontal: null };
    } else if (editDrag.kind === 'image') {
      const dx = p.x - editDrag.startX;
      const dy = p.y - editDrag.startY;
      if (!card.image.pos) card.image.pos = { preset: 'center', x: 0.5, y: 0.5 };
      let cx = editDrag.origX * w + dx;
      let cy = editDrag.origY * h + dy;
      const snapped = applySnapToCenter(cx, cy, card, w, h, 'image');
      card.image.pos.preset = 'custom';
      card.image.pos.x = clamp(snapped.cx / w, 0.05, 0.95);
      card.image.pos.y = clamp(snapped.cy / h, 0.05, 0.95);
      syncCardControlsFromData(selectedCardIndex);
    } else {
      const dx = p.x - editDrag.startX;
      const dy = p.y - editDrag.startY;
      let cx = editDrag.origX * w + dx;
      let cy = editDrag.origY * h + dy;
      const snapped = applySnapToCenter(cx, cy, card, w, h, 'text');
      card.pos.preset = 'custom';
      card.pos.x = clamp(snapped.cx / w, 0.05, 0.95);
      card.pos.y = clamp(snapped.cy / h, 0.05, 0.95);
      syncCardControlsFromData(selectedCardIndex);
    }

    refreshEditView();
  });

  const endDrag = () => {
    if (editDrag) scheduleSaveProject();
    editDrag = null;
    snapGuides = { vertical: null, horizontal: null };
    if (!isPreviewing) refreshEditView();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
}

function stopPreview() {
  if (!isPreviewing) return;
  isPreviewing = false;
  btnStop.disabled = true;
  updateActionButtons();

  if (!audioPlayer.paused) {
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
  }

  if (bg.type === 'video' && bg.el) {
    try { bg.el.pause(); } catch {}
    try { bg.el.currentTime = 0; } catch {}
  }

  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;

  setProgress(0);
  setStatus('Stopped.');
}

function previewLoop() {
  if (!isPreviewing) return;
  const dur = totalDuration();
  const t = (performance.now() - previewStartMs) / 1000;
  drawFrame(t);
  setProgress(dur > 0 ? t / dur : 0);
  setStatus(`Previewing... ${Math.min(t, dur).toFixed(1)} / ${dur.toFixed(1)}s`);
  if (t >= dur) {
    stopPreview();
    setStatus('Preview finished.');
    return;
  }
  rafId = requestAnimationFrame(previewLoop);
}

btnPreview.addEventListener('click', () => {
  if (!isProjectValid()) return;

  returnToEditor();
  canvas.style.display = 'block';
  resultVideo.style.display = 'none';

  isPreviewing = true;
  canvas.classList.remove('editMode');
  btnPreview.disabled = true;
  btnExport.disabled = true;
  btnStop.disabled = false;

  previewStartMs = performance.now();

  if (bg.type === 'video' && bg.el) {
    try { bg.el.currentTime = 0; } catch {}
    try { bg.el.play(); } catch {}
  }

  if (audioPlayer.src) {
    try { audioPlayer.currentTime = 0; audioPlayer.play()?.catch(() => {}); } catch {}
  }

  setProgress(0);
  setStatus('Previewing...');
  rafId = requestAnimationFrame(previewLoop);
});

btnStop.addEventListener('click', stopPreview);

const KIND_NOUN = { image: 'image', video: 'video', audio: 'audio file', font: 'font' };

// Asks "Upload from computer / Choose from library" and resolves the media to attach:
// { url, name, kind, assetId, ext, ownedUrl } or null. Computer uploads go into the Library first;
// if that fails the file is used from memory for this session.
async function acquireMedia(anchor, { kinds, title }) {
  const choice = await libraryUi.chooseMedia(anchor, { kinds, title });
  if (!choice) return null;
  if (choice.asset) {
    const a = choice.asset;
    return { url: a.url, name: a.name, kind: a.kind, assetId: a.id, ext: a.ext, ownedUrl: false };
  }
  const file = choice.files[0];
  const kind = storage.guessKindFromFile(file);
  if (!kinds.includes(kind)) {
    setStatus(`${file.name} isn't ${kinds.length > 1 ? 'a supported' : `a ${KIND_NOUN[kinds[0]]}`} file.`);
    return null;
  }
  setStatus(`Adding ${file.name} to the Library…`);
  let reason = '';
  try {
    const { assets, errors } = await storage.uploadAssets([file]);
    const a = assets[0];
    if (a) {
      setStatus(`Added ${file.name} to the Library.`);
      if (currentView === 'library') libraryUi.renderMedia();
      return { url: a.url, name: a.name, kind: a.kind, assetId: a.id, ext: a.ext, ownedUrl: false };
    }
    reason = errors.length ? describeUploadErrors(errors) : 'unknown error';
  } catch (err) {
    reason = err?.message || String(err);
  }
  setStatus(`Couldn't save ${file.name} to the Library (${reason}). Using it for this session only.`);
  const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  return { url: URL.createObjectURL(file), name: file.name, kind, assetId: null, ext, ownedUrl: true };
}

btnBrowseAudio?.addEventListener('click', async () => {
  const media = await acquireMedia(btnBrowseAudio, { kinds: ['audio'], title: 'Choose audio' });
  if (media) attachAudioSource(media);
});

btnClearAudio?.addEventListener('click', () => clearAudio());
btnClearBg?.addEventListener('click', () => clearBackground());

btnBrowseBg?.addEventListener('click', async () => {
  const media = await acquireMedia(btnBrowseBg, { kinds: ['image', 'video'], title: 'Choose a background' });
  if (!media) return;
  const ok = await attachBackgroundSource({ ...media, type: media.kind });
  if (!ok && media.ownedUrl) revokeOwnedUrl(media.url);
});

// Background upload
function syncBgVideoControls() {
  const isVideo = bg.type === 'video' && bg.el;
  const opts = $('#bgVideoOptions');
  if (opts) opts.style.display = isVideo ? 'block' : 'none';
  if (!isVideo) return;

  const mute = !!bgMutePreviewEl?.checked;
  const loop = !!bgLoopEl?.checked;
  bg.el.loop = loop;
  bg.el.muted = mute;
  bg.el.volume = mute ? 0 : 1;
  pauseBgVideoForIdle();
}

function attachBackgroundVideo(vid, url, displayName, { restored = false, meta = {}, onDone } = {}) {
  let ready = false;
  const onReady = () => {
    if (ready) return;
    ready = true;
    bg = { type: 'video', url, el: vid, ...meta };
    syncBgVideoControls();
    try { vid.currentTime = 0; } catch {}
    try { vid.pause(); } catch {}
    syncBgUi(displayName, { restored });
    refreshCanvasFromSettings();
    scheduleSaveProject(true);
    onDone?.(true);
  };

  vid.addEventListener('loadedmetadata', onReady);
  vid.addEventListener('loadeddata', onReady);
  vid.addEventListener('error', () => {
    if (ready) return;
    setStatus('Could not load background video. Try MP4 or WebM.');
    onDone?.(false);
  });
  vid.load();
}

bgLoopEl?.addEventListener('change', () => {
  syncBgVideoControls();
  refreshCanvasFromSettings();
});
bgMutePreviewEl?.addEventListener('change', () => {
  syncBgVideoControls();
});

function ensureCardDefaults(card) {
  if (!card.pos) card.pos = { preset: 'center', x: 0.5, y: 0.5, dvd: false };
  if (!card.pos.preset) card.pos.preset = 'center';
  if (typeof card.pos.x !== 'number') card.pos.x = 0.5;
  if (typeof card.pos.y !== 'number') card.pos.y = 0.5;
  if (typeof card.pos.dvd !== 'boolean') card.pos.dvd = false;
  if (typeof card.duration !== 'number') card.duration = 2.0;
  if (typeof card.text !== 'string') card.text = '';
  if (card.image === undefined) card.image = null;
  if (card.image?.el) {
    if (!card.image.pos) card.image.pos = { preset: 'center', x: 0.5, y: 0.5 };
    if (typeof card.image.scale !== 'number') card.image.scale = 65;
  }
}

function cardHasContent(card) {
  const hasText = !!(card.text || '').trim();
  const hasImage = !!(card.image?.el);
  return hasText || hasImage;
}

function isProjectValid() {
  return cards.length > 0 && cards.every(cardHasContent);
}

function updateActionButtons() {
  const valid = isProjectValid();
  if (!isPreviewing) {
    btnPreview.disabled = !valid;
    btnExport.disabled = !valid;
  }
}

function revokeCardImage(card) {
  if (card?.image?.ownedUrl && !cards.some((c) => c !== card && c.image?.url === card.image.url)) {
    revokeOwnedUrl(card.image.url);
  }
  if (card) card.image = null;
}

function cloneCard(card) {
  ensureCardDefaults(card);
  const copy = {
    text: card.text,
    duration: card.duration,
    pos: { ...card.pos },
    image: null,
  };
  const family = (card.fontFamily || '').trim();
  const size = Number(card.fontSize);
  if (family) copy.fontFamily = family;
  if (Number.isFinite(size) && size > 0) copy.fontSize = size;
  if (card.image?.url && card.image?.el) {
    copy.image = {
      url: card.image.url,
      el: card.image.el,
      name: card.image.name || 'image',
      assetId: card.image.assetId || null,
      ownedUrl: !!card.image.ownedUrl,
      scale: getImageScalePct(card),
      pos: { ...getImagePos(card) },
    };
  }
  return copy;
}

function redrawIdle() {
  if (isPreviewing) return;
  drawFrame(getIdlePreviewTime());
}

function getCardContentAlpha(active, tSeconds, enableFade) {
  if (!enableFade) return 1;
  const fade = 0.18;
  const inA = Math.min(1, active.localT / fade);
  const outA = Math.min(1, (active.end - tSeconds) / fade);
  return clamp(Math.min(inA, outA), 0, 1);
}

/* Drag & drop reorder */
let dragFromIndex = null;

function onDragStart(idx, cardEl, e) {
  dragFromIndex = idx;
  cardEl.classList.add('dragging');
  try {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  } catch {}
}
function onDragEnd(el) {
  el.classList.remove('dragging');
  [...cardsEl.querySelectorAll('.cardItem')].forEach(x => x.classList.remove('dropTarget'));
  dragFromIndex = null;
}
function onDragOver(targetEl, e) {
  e.preventDefault();
  targetEl.classList.add('dropTarget');
}
function onDragLeave(targetEl) {
  targetEl.classList.remove('dropTarget');
}
function onDrop(toIdx, targetEl, e) {
  e.preventDefault();
  targetEl.classList.remove('dropTarget');

  const fromIdx = dragFromIndex ?? Number(e.dataTransfer?.getData('text/plain'));
  if (!Number.isFinite(fromIdx) || fromIdx === toIdx) return;

  const selectedBefore = selectedCardIndex;
  const lastBefore = lastSelectedCardIndex;
  const item = cards.splice(fromIdx, 1)[0];
  cards.splice(toIdx, 0, item);

  if (selectedBefore != null && Number.isFinite(selectedBefore)) {
    selectedCardIndex = adjustCardIndexAfterReorder(selectedBefore, fromIdx, toIdx);
  }
  if (lastBefore != null && Number.isFinite(lastBefore)) {
    lastSelectedCardIndex = adjustCardIndexAfterReorder(lastBefore, fromIdx, toIdx);
  }

  renderCardsUI();
  scheduleSaveProject();
  if (!isPreviewing) redrawIdle();
}

// Icons
const ICON_DUP = `
<svg viewBox="0 0 24 24" fill="none">
  <path d="M9 9h10v10H9V9Z" stroke="currentColor" stroke-width="2"/>
  <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" stroke="currentColor" stroke-width="2"/>
</svg>`;
const ICON_DEL = `
<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M4 7h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18 7l-.8 12.2A2 2 0 0 1 15.2 21H8.8a2 2 0 0 1-2-1.8L6 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M10 11v6M14 11v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
</svg>`;
const ICON_COLLAPSE = `
<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M6 15l6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
const ICON_GRIP = `
<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
  <circle cx="5.5" cy="4" r="1.25"/>
  <circle cx="10.5" cy="4" r="1.25"/>
  <circle cx="5.5" cy="8" r="1.25"/>
  <circle cx="10.5" cy="8" r="1.25"/>
  <circle cx="5.5" cy="12" r="1.25"/>
  <circle cx="10.5" cy="12" r="1.25"/>
</svg>`;

const cardElToCard = new WeakMap();
const CARD_ANIM_MS = 240;
const CARD_ANIM_EASING = 'cubic-bezier(.2, .7, .2, 1)';
const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');

function captureCardLayout() {
  const prev = new Map();
  for (const el of cardsEl.querySelectorAll('.cardItem')) {
    const card = cardElToCard.get(el);
    if (card) prev.set(card, { rect: el.getBoundingClientRect(), expanded: el.classList.contains('cardItem-selected') });
  }
  return prev;
}

// FLIP: cards are rebuilt on every render, so animate each new element from its old box.
function animateCardLayout(prev) {
  if (!prev.size || reducedMotionQuery?.matches || typeof Element.prototype.animate !== 'function') return;
  const opts = { duration: CARD_ANIM_MS, easing: CARD_ANIM_EASING };
  for (const el of cardsEl.querySelectorAll('.cardItem')) {
    const old = prev.get(cardElToCard.get(el));
    if (!old) {
      el.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], opts);
      continue;
    }
    const now = el.getBoundingClientRect();
    const dx = old.rect.left - now.left;
    const dy = old.rect.top - now.top;
    const from = `translate(${dx}px, ${dy}px)`;
    const expanded = el.classList.contains('cardItem-selected');
    if (expanded && !old.expanded) {
      // Grow by unclipping from the tile's old size; avoids scaling (stretched text).
      const right = Math.max(0, now.width - old.rect.width);
      const bottom = Math.max(0, now.height - old.rect.height);
      el.animate([
        { transform: from, clipPath: `inset(0 ${right}px ${bottom}px 0 round 14px)` },
        { transform: 'none', clipPath: 'inset(0 0 0 0 round 14px)' },
      ], opts);
      el.querySelector('.cardBody')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CARD_ANIM_MS, easing: 'ease-out' });
    } else if (!expanded && old.expanded) {
      el.animate([
        { transform: `${from} scale(1.04)`, opacity: 0.35 },
        { transform: 'none', opacity: 1 },
      ], opts);
    } else if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      el.animate([{ transform: from }, { transform: 'none' }], opts);
    }
  }
}

// Vertical only, from the untransformed layout box (the card may be mid-FLIP), below the sticky top bar.
function scrollCardIntoView(el) {
  if (!el) return;
  let top = 0;
  for (let n = el; n; n = n.offsetParent) top += n.offsetTop;
  const bottom = top + el.offsetHeight;
  const margin = 8;
  const viewTop = window.scrollY + ($('.topbar')?.offsetHeight || 0) + margin;
  const viewBottom = window.scrollY + window.innerHeight - margin;
  let delta = 0;
  if (top < viewTop) delta = top - viewTop;
  else if (bottom > viewBottom) delta = Math.min(bottom - viewBottom, top - viewTop);
  if (delta) window.scrollBy({ top: delta, left: 0 });
}

function renderCardsUI() {
  const prevLayout = captureCardLayout();
  cardsEl.innerHTML = '';

  cards.forEach((c, idx) => {
    ensureCardDefaults(c);

    const expanded = idx === selectedCardIndex;
    const wrap = document.createElement('div');
    cardElToCard.set(wrap, c);
    wrap.className = 'cardItem';
    wrap.dataset.cardIndex = String(idx);
    if (expanded) wrap.classList.add('cardItem-selected');
    if (!cardHasContent(c)) wrap.classList.add('cardItem-invalid');

    const hasImage = !!c.image?.el;
    const imageControlsHidden = hasImage ? '' : 'style="display:none;"';

    wrap.innerHTML = `
      <div class="cardDragBar">
        <div class="cardDragHandle" draggable="true" data-help="Drag to move this card earlier or later in the bump.">${ICON_GRIP}</div>
        <div class="cardIdx">Card ${idx + 1}${idx === selectedCardIndex ? ' · editing' : ''}</div>
        <div class="iconRow">
          ${expanded ? `<button class="iconBtn" data-act="collapse" aria-label="Collapse card" data-help="Collapse this card back to its summary (Esc).">${ICON_COLLAPSE}</button>` : ''}
          <button class="iconBtn" data-act="dup" aria-label="Duplicate card" data-help="Duplicate this card right after it, including its image and style.">${ICON_DUP}</button>
          <button class="iconBtn iconBtn-danger" data-act="del" aria-label="Delete card" data-help="Delete this card. Its image stays in the Library.">${ICON_DEL}</button>
        </div>
      </div>

      <div class="cardSummary">
        <div class="cardSummaryText" data-field="summary-text"></div>
        <div class="cardSummaryMeta">
          <span data-field="summary-duration"></span>
          <span class="cardSummaryTag" data-field="summary-font" hidden>Custom style</span>
          <img class="cardSummaryThumb" data-field="summary-thumb" alt="" hidden />
        </div>
      </div>

      <div class="cardBody">
      <div class="cardBodyCol">
      <div class="split">
        <label>
          Text
          <textarea data-field="text" placeholder="Optional if image is set" data-help="The words on this card. Line breaks are kept and long lines wrap to fit."></textarea>
        </label>
        <label class="durationField">
          Seconds
          <input data-field="duration" type="number" min="0.1" step="0.1" data-help="How long this card stays on screen, in seconds. The bump's total length is shown above the preview." />
          <div class="durationSuggest" data-field="duration-suggest">
            <span class="durationSuggestVal" data-field="duration-suggest-val" role="button" tabindex="0" data-help="Use the suggested time, based on how much text the card has."></span>
          </div>
        </label>
      </div>

      <div class="posRow">
        <label>
          Text position
          <select data-field="text-preset" data-help="Where the text sits on screen. Pick a preset, or drag the text in the preview for a custom spot.">${PRESET_OPTIONS}</select>
        </label>
      </div>
      <div class="cardError" data-field="error" style="display:none;">Cannot be empty — add text or an image.</div>
      </div>

      <div class="cardBodyCol">
      <div class="fontRow">
        <label>
          Font override
          <select data-field="font-family-preset" data-help="Use a different font on just this card. Leave on Default to follow Text style."></select>
        </label>
        <label>
          Size override
          <input data-field="font-size" type="number" min="12" max="200" placeholder="Default" data-help="Use a different text size on just this card, in pixels. Leave blank to follow Text style." />
        </label>
      </div>
      </div>

      <div class="cardBodyCol">
      <div class="cardImageRow">
        <div class="cardImageControls">
          <button type="button" class="btn small secondary" data-act="browse" aria-haspopup="menu" data-help="Add a picture or logo to this card, from your computer or the Library.">Add image</button>
          <button type="button" class="btn small secondary" data-act="clear-image" style="display:none;" data-help="Remove the image from this card. The file stays in the Library.">Clear</button>
        </div>
        <span class="cardImageName" data-field="image-name">No image</span>
        <img class="cardImagePreview" data-field="image-preview" alt="" style="display:none;" />
      </div>

      <div class="cardImageControlsPanel" data-field="image-controls" ${imageControlsHidden}>
        <label>
          Image size
          <div class="sliderRow">
            <input data-field="image-scale" type="range" min="10" max="100" step="1" data-help="How big the image is on this card. You can also drag its corner in the preview." />
            <span data-field="image-scale-val">65%</span>
          </div>
        </label>
        <label>
          Image position
          <select data-field="image-preset" data-help="Where the image sits. Pick a preset, or drag the image in the preview.">${PRESET_OPTIONS}</select>
        </label>
      </div>
      </div>
      </div>
    `;

    const ta = wrap.querySelector('textarea[data-field="text"]');
    const dur = wrap.querySelector('input[data-field="duration"]');
    const durationSuggestVal = wrap.querySelector('[data-field="duration-suggest-val"]');
    const textPresetSel = wrap.querySelector('select[data-field="text-preset"]');
    const fontFamilyPreset = wrap.querySelector('select[data-field="font-family-preset"]');
    const fontSizeInput = wrap.querySelector('input[data-field="font-size"]');
    const imagePresetSel = wrap.querySelector('select[data-field="image-preset"]');
    const imageScale = wrap.querySelector('input[data-field="image-scale"]');
    const imageScaleVal = wrap.querySelector('[data-field="image-scale-val"]');
    const imageControls = wrap.querySelector('[data-field="image-controls"]');
    const imageName = wrap.querySelector('[data-field="image-name"]');
    const imagePreview = wrap.querySelector('[data-field="image-preview"]');
    const errorEl = wrap.querySelector('[data-field="error"]');
    const browseBtn = wrap.querySelector('button[data-act="browse"]');
    const clearImageBtn = wrap.querySelector('button[data-act="clear-image"]');
    const dragHandle = wrap.querySelector('.cardDragHandle');

    const stopCardSelect = (e) => e.stopPropagation();

    for (const el of wrap.querySelectorAll('input, textarea, select, button, .sliderRow, .cardImageControlsPanel, .durationSuggestVal')) {
      el.addEventListener('pointerdown', stopCardSelect);
      el.addEventListener('mousedown', stopCardSelect);
    }

    const syncCardValidationUi = () => {
      const valid = cardHasContent(cards[idx]);
      wrap.classList.toggle('cardItem-invalid', !valid);
      errorEl.style.display = valid ? 'none' : 'block';
      updateActionButtons();
    };

    const syncImageUi = () => {
      const img = cards[idx].image;
      if (img?.el) {
        imageName.textContent = img.name || 'Image';
        imagePreview.src = img.url;
        imagePreview.style.display = 'block';
        clearImageBtn.style.display = '';
        imageControls.style.display = '';
        imagePresetSel.value = getImagePos(cards[idx]).preset;
        imageScale.value = String(getImageScalePct(cards[idx]));
        imageScaleVal.textContent = `${getImageScalePct(cards[idx])}%`;
      } else {
        imageName.textContent = 'No image';
        imagePreview.removeAttribute('src');
        imagePreview.style.display = 'none';
        clearImageBtn.style.display = 'none';
        imageControls.style.display = 'none';
      }
    };

    const syncDurationSuggest = () => {
      const suggested = suggestCardDuration(cards[idx]);
      const current = Number(cards[idx].duration || 0);
      const matches = Math.abs(current - suggested) < 0.05;
      durationSuggestVal.textContent = `Suggested: ${suggested.toFixed(1)}s`;
      durationSuggestVal.classList.toggle('durationSuggestVal-applied', matches);
      durationSuggestVal.setAttribute('aria-disabled', matches ? 'true' : 'false');
    };

    const applySuggestedDuration = () => {
      const suggested = suggestCardDuration(cards[idx]);
      const current = Number(cards[idx].duration || 0);
      if (Math.abs(current - suggested) < 0.05) return;
      cards[idx].duration = suggested;
      dur.value = suggested.toFixed(1);
      syncDurationSuggest();
      updateMeta();
    };

    ta.value = c.text ?? '';
    autosizeTA(ta);

    dur.value = Number(c.duration || 0).toString();
    textPresetSel.value = c.pos?.preset || 'center';
    fontSizeInput.value = Number.isFinite(Number(c.fontSize)) && Number(c.fontSize) > 0
      ? String(c.fontSize)
      : '';

    fillFontSelect(fontFamilyPreset, c.fontFamily, { includeCardDefault: true });
    if (c.image?.el) {
      imagePresetSel.value = getImagePos(c).preset;
      imageScale.value = String(getImageScalePct(c));
      imageScaleVal.textContent = `${getImageScalePct(c)}%`;
    }
    syncImageUi();
    syncCardValidationUi();
    syncDurationSuggest();

    if (!expanded) {
      const summaryText = wrap.querySelector('[data-field="summary-text"]');
      const text = (c.text || '').trim();
      summaryText.textContent = text || (hasImage ? 'Image only' : 'Empty card');
      summaryText.classList.toggle('cardSummaryText-muted', !text);
      summaryText.style.fontFamily = getCardTextStyle(c).fontFamily;
      wrap.querySelector('[data-field="summary-duration"]').textContent = `${Number(c.duration || 0).toFixed(1)}s`;
      wrap.querySelector('[data-field="summary-font"]').hidden = !cardUsesCustomTextStyle(c);
      if (hasImage) {
        const thumb = wrap.querySelector('[data-field="summary-thumb"]');
        thumb.src = c.image.url;
        thumb.hidden = false;
      }
    }

    ta.addEventListener('input', () => {
      cards[idx].text = ta.value;
      autosizeTA(ta);
      syncCardValidationUi();
      syncDurationSuggest();
      scheduleSaveProject();
      if (!isPreviewing) redrawIdle();
    });

    dur.addEventListener('input', () => {
      cards[idx].duration = Math.max(0.1, Number(dur.value || 0.1));
      syncDurationSuggest();
      updateMeta();
      scheduleSaveProject();
    });

    durationSuggestVal.addEventListener('click', (e) => {
      e.stopPropagation();
      applySuggestedDuration();
    });

    durationSuggestVal.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      applySuggestedDuration();
    });

    browseBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const card = cards[idx];
      const media = await acquireMedia(browseBtn, { kinds: ['image'], title: 'Choose an image' });
      if (!media) return;
      if (!cards.includes(card)) {
        if (media.ownedUrl) revokeOwnedUrl(media.url);
        return;
      }
      const prev = card.image;
      const ok = await attachCardImageSource(card, media, {
        scale: prev?.scale ?? 65,
        pos: prev?.pos || { preset: 'center', x: 0.5, y: 0.5 },
      });
      if (ok && prev?.ownedUrl && prev.url !== media.url) revokeOwnedUrl(prev.url);
    });

    clearImageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      revokeCardImage(cards[idx]);
      syncImageUi();
      syncCardValidationUi();
      syncDurationSuggest();
      if (!isPreviewing) redrawIdle();
    });

    imageScale.addEventListener('input', () => {
      if (!cards[idx].image?.el) return;
      cards[idx].image.scale = clamp(Number(imageScale.value) || 65, 10, 100);
      imageScaleVal.textContent = `${cards[idx].image.scale}%`;
      if (!isPreviewing) redrawIdle();
    });

    imagePresetSel.addEventListener('change', () => {
      if (!cards[idx].image?.el) return;
      if (!cards[idx].image.pos) cards[idx].image.pos = { preset: 'center', x: 0.5, y: 0.5 };
      applyPresetToPos(cards[idx].image.pos, imagePresetSel.value);
      if (!isPreviewing) redrawIdle();
    });

    textPresetSel.addEventListener('change', () => {
      applyPresetToPos(cards[idx].pos, textPresetSel.value);
      if (!isPreviewing) redrawIdle();
    });

    const syncCardFontFromInputs = () => {
      cards[idx].fontFamily = fontFamilyPreset?.value || undefined;
      const size = Number(fontSizeInput.value);
      if (Number.isFinite(size) && size > 0) cards[idx].fontSize = clamp(size, 12, 200);
      else delete cards[idx].fontSize;
      wrap.classList.toggle('cardItem-customFont', cardUsesCustomTextStyle(cards[idx]));
      scheduleSaveProject();
      if (!isPreviewing) redrawIdle();
    };

    fontFamilyPreset?.addEventListener('change', syncCardFontFromInputs);
    fontSizeInput.addEventListener('input', syncCardFontFromInputs);
    wrap.classList.toggle('cardItem-customFont', cardUsesCustomTextStyle(c));

    wrap.addEventListener('click', (e) => {
      if (e.target.closest('.cardDragHandle,button,input,textarea,select,label,.sliderRow,.durationSuggestVal')) return;
      if (selectedCardIndex === idx) return;
      setSelectedCard(idx);
      scrollCardIntoView(cardsEl.querySelector('.cardItem-selected'));
    });

    // Clicking into text/duration/etc. should select this card without rebuilding (keeps focus)
    wrap.addEventListener('focusin', (e) => {
      if (!e.target.closest('input, textarea, select')) return;
      if (selectedCardIndex === idx) return;
      setSelectedCard(idx, { rebuild: false });
    });

    dragHandle.addEventListener('dragstart', (e) => {
      e.stopPropagation();
      onDragStart(idx, wrap, e);
    });
    dragHandle.addEventListener('dragend', () => onDragEnd(wrap));

    wrap.addEventListener('dragover', (e) => onDragOver(wrap, e));
    wrap.addEventListener('dragleave', () => onDragLeave(wrap));
    wrap.addEventListener('drop', (e) => onDrop(idx, wrap, e));

    wrap.querySelectorAll('button[data-act]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.getAttribute('data-act');
        if (act === 'browse' || act === 'clear-image') return;
        if (act === 'collapse') {
          deselectCard();
          return;
        }
        if (act === 'del') {
          revokeCardImage(cards[idx]);
          cards.splice(idx, 1);
          if (!cards.length) {
            selectedCardIndex = null;
            lastSelectedCardIndex = null;
          } else {
            selectedCardIndex = adjustCardIndexAfterRemoval(selectedCardIndex, idx);
            lastSelectedCardIndex = adjustCardIndexAfterRemoval(lastSelectedCardIndex, idx);
          }
        } else if (act === 'dup') {
          cards.splice(idx + 1, 0, cloneCard(cards[idx]));
        }

        renderCardsUI();
        updateMeta();
        scheduleSaveProject();
        if (!isPreviewing) redrawIdle();
      });
    });

    cardsEl.appendChild(wrap);
  });

  animateCardLayout(prevLayout);
  updateMeta();
  updateActionButtons();
}

btnAdd.addEventListener('click', () => {
  if (isShowingExportResult()) returnToEditor();
  cards.push({ text: 'New card', duration: 2.0, pos: { preset: 'center', x: 0.5, y: 0.5, dvd: false } });
  selectedCardIndex = cards.length - 1;
  renderCardsUI();
  scheduleSaveProject();
  if (!isPreviewing) redrawIdle();
});

btnAddOutro.addEventListener('click', () => {
  if (isShowingExportResult()) returnToEditor();
  cards.push(makeOutroCard(brandUi?.getBrand()));
  selectedCardIndex = cards.length - 1;
  renderCardsUI();
  scheduleSaveProject();
  if (!isPreviewing) redrawIdle();
});

function loadExampleCards() {
  if (isShowingExportResult()) returnToEditor();
  cards.forEach(revokeCardImage);
  cards = [
    { text: 'Ahoy.', duration: 2.0, pos: { preset: 'center', x: 0.5, y: 0.5, dvd: false } },
    { text: 'Server maintenance. Sunday. 2-4am.', duration: 3.0, pos: { preset: 'center', x: 0.5, y: 0.5, dvd: false } },
    {
      text: 'Sorry for interrupting the free movies. Devastating, I know.',
      duration: 5.0,
      pos: { preset: 'center', x: 0.5, y: 0.5, dvd: false },
    },
    { text: 'You\'ll be alright.', duration: 2.0, pos: { preset: 'center', x: 0.5, y: 0.5, dvd: false } },
  ];
  selectedCardIndex = null;
  lastSelectedCardIndex = 0;
  const brand = brandUi?.getBrand();
  bumpBrand = snapshotBrand(brand);
  cards.push(makeOutroCard(brand));
  renderCardsUI();
  if (!isPreviewing) redrawIdle();
  scheduleSaveProject();
}

async function buildTemplateRecord(name) {
  const project = await serializeProject();
  const settings = { ...project.settings };
  delete settings.exportTitle;
  return {
    kind: TEMPLATE_KIND,
    version: TEMPLATE_VERSION,
    name: normalizeTemplateName(name),
    cards: project.cards,
    settings,
    audio: project.audio,
    background: project.background,
    selectedCardIndex: project.selectedCardIndex,
    lastSelectedCardIndex: project.lastSelectedCardIndex,
  };
}

// Moves inline media (dataUrl) in a template record into the Library and swaps in assetIds.
async function internalizeTemplateMedia(record) {
  const out = structuredClone(record);
  const failed = [];
  const adopt = async (saved, fallback) => {
    if (!saved?.dataUrl || saved.assetId) return;
    const asset = await adoptIntoLibrary(saved.dataUrl, saved.name, fallback);
    if (asset) {
      saved.assetId = asset.id;
      if (asset.kind === 'audio') saved.ext = asset.ext;
      delete saved.dataUrl;
    } else {
      failed.push(saved.name || fallback);
    }
  };
  for (const c of out.cards || []) await adopt(c.image, 'image');
  await adopt(out.audio, 'audio');
  await adopt(out.background, 'background');
  out.kind = TEMPLATE_KIND;
  out.version = TEMPLATE_VERSION;
  delete out.id;
  delete out.savedAt;
  return { record: out, failed };
}

function templateAssetIds(record) {
  const ids = new Set();
  for (const c of record.cards || []) if (c.image?.assetId) ids.add(c.image.assetId);
  if (record.audio?.assetId) ids.add(record.audio.assetId);
  if (record.background?.assetId) ids.add(record.background.assetId);
  const stacks = [record.settings?.fontFamily, ...(record.cards || []).map((c) => c.fontFamily)];
  for (const stack of stacks) {
    for (const m of String(stack || '').matchAll(USER_FONT_ID_RE)) ids.add(m[1]);
  }
  return [...ids];
}

function remapTemplateAssets(record, idMap) {
  const swap = (saved) => {
    if (saved?.assetId && idMap[saved.assetId]) saved.assetId = idMap[saved.assetId];
  };
  const swapStack = (stack) => (typeof stack === 'string'
    ? stack.replace(USER_FONT_ID_RE, (all, id) => (idMap[id] ? `"${USER_FONT_FAMILY_PREFIX}${idMap[id]}"` : all))
    : stack);
  for (const c of record.cards || []) {
    swap(c.image);
    c.fontFamily = swapStack(c.fontFamily);
  }
  swap(record.audio);
  swap(record.background);
  if (record.settings) record.settings.fontFamily = swapStack(record.settings.fontFamily);
  return record;
}

function templateBits(t) {
  const bits = ['cards'];
  if (t.hasAudio ?? savedMediaPresent(t.audio)) bits.push('audio');
  if (t.hasBackground ?? savedMediaPresent(t.background)) bits.push('background');
  return bits;
}

async function refreshTemplatesUi(preferredId) {
  if (!templateSelect) return;
  let templates = [];
  try { templates = await storage.listTemplates(); } catch {}
  const prev = preferredId || templateSelect.value;
  templateSelect.innerHTML = '';
  updateTemplatesToggleLabel(templates.length);

  if (!templates.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No templates saved';
    templateSelect.appendChild(opt);
    templateSelect.disabled = true;
    if (btnLoadTemplate) btnLoadTemplate.disabled = true;
    if (btnDeleteTemplate) btnDeleteTemplate.disabled = true;
    if (btnExportTemplate) btnExportTemplate.disabled = true;
    return;
  }
  templateSelect.disabled = false;
  for (const t of templates) {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `${t.name} (${templateBits(t).join(', ')})`;
    templateSelect.appendChild(opt);
  }
  const match = templates.find((t) => t.id === prev);
  templateSelect.value = match ? match.id : templates[0].id;
  const hasSel = !!templateSelect.value;
  if (btnLoadTemplate) btnLoadTemplate.disabled = !hasSel;
  if (btnDeleteTemplate) btnDeleteTemplate.disabled = !hasSel;
  if (btnExportTemplate) btnExportTemplate.disabled = !hasSel;
}

async function templatesChanged(preferredId) {
  await refreshTemplatesUi(preferredId);
  if (currentView === 'library') await libraryUi.renderTemplates();
}

function updateTemplatesToggleLabel(count) {
  if (!btnTemplates) return;
  btnTemplates.textContent = count > 0 ? `Templates (${count})` : 'Templates';
}

function isTemplatesPanelOpen() {
  return !!(templatesPanel && !templatesPanel.hidden);
}

function setTemplatesPanelOpen(open) {
  if (!templatesPanel || !btnTemplates) return;
  templatesPanel.hidden = !open;
  btnTemplates.setAttribute('aria-expanded', open ? 'true' : 'false');
  btnTemplates.classList.toggle('btnTemplatesActive', open);
  try {
    localStorage.setItem(TEMPLATES_PANEL_KEY, open ? '1' : '0');
  } catch {}
}

function initTemplatesPanel() {
  let open = false;
  try { open = localStorage.getItem(TEMPLATES_PANEL_KEY) === '1'; } catch {}
  setTemplatesPanelOpen(open);
}

btnTemplates?.addEventListener('click', () => {
  setTemplatesPanelOpen(!isTemplatesPanelOpen());
});

// Saves under `name`, asking before replacing an existing template. Resolves the summary or null.
async function storeTemplate(record, { confirmReplace = true } = {}) {
  const { record: clean, failed } = await internalizeTemplateMedia(record);
  if (failed.length) {
    setStatus(`Couldn't add ${failed.join(', ')} to the Library; ${failed.length === 1 ? 'it was' : 'they were'} left out of the template.`);
    for (const c of clean.cards) if (c.image?.dataUrl) delete c.image;
    if (clean.audio?.dataUrl) clean.audio = null;
    if (clean.background?.dataUrl) clean.background = null;
  }
  try {
    return await storage.createTemplate(clean);
  } catch (err) {
    if (err.status !== 409) throw err;
  }
  const existing = await storage.findTemplateByName(clean.name);
  if (confirmReplace) {
    const ok = await showConfirm(
      `Replace the saved template "${clean.name}"?`,
      { title: 'Overwrite template?', confirmLabel: 'Replace' },
    );
    if (!ok) return null;
  }
  return storage.updateTemplate(existing.id, clean);
}

async function saveCurrentAsTemplate(name) {
  const normalized = normalizeTemplateName(name);
  if (!normalized) {
    setStatus('Enter a template name.');
    return false;
  }
  if (!cards.length) {
    setStatus('Add at least one card before saving a template.');
    return false;
  }
  try {
    const saved = await storeTemplate(await buildTemplateRecord(normalized));
    if (!saved) return false;
    await templatesChanged(saved.id);
    setStatus(`Template "${saved.name}" saved (${templateBits(saved).join(', ')}).`);
    return true;
  } catch (err) {
    setStatus(`Could not save template: ${err?.message || err}`);
    return false;
  }
}

async function loadTemplateById(id) {
  if (!id) return;
  let data = null;
  try { data = await storage.getTemplate(id); } catch {}
  if (!data?.cards?.length) {
    setStatus('Template not found or empty.');
    return;
  }
  if (projectHasContent()) {
    const ok = await showConfirm(
      describeTemplateLoad(data),
      { title: 'Load template?', confirmLabel: 'Load template' },
    );
    if (!ok) return;
  }
  setView('bumps');
  if (isShowingExportResult()) returnToEditor();
  const ok = await applyProjectData(data, { mode: 'template' });
  if (!ok) {
    setStatus('Could not load template.');
    return;
  }
  if (templateSelect) templateSelect.value = id;
  scheduleSaveProject(true);
  setStatus(`Loaded template "${data.name}". Edit the cards and export when ready.`);
}

btnSaveTemplate?.addEventListener('click', async () => {
  const name = await showPrompt(
    'Save your current cards and settings as a reusable template.',
    { title: 'Save as template', label: 'Template name', confirmLabel: 'Save template' }
  );
  if (name == null) return;
  await saveCurrentAsTemplate(name);
});

btnLoadTemplate?.addEventListener('click', () => { loadTemplateById(templateSelect?.value); });

templateSelect?.addEventListener('change', () => {
  const hasSel = !!templateSelect.value;
  if (btnLoadTemplate) btnLoadTemplate.disabled = !hasSel;
  if (btnDeleteTemplate) btnDeleteTemplate.disabled = !hasSel;
  if (btnExportTemplate) btnExportTemplate.disabled = !hasSel;
});

btnDeleteTemplate?.addEventListener('click', async () => {
  const id = templateSelect?.value;
  if (!id) return;
  const name = templateSelect.selectedOptions[0]?.textContent?.replace(/ \([^)]*\)$/, '') || id;
  const ok = await showConfirm(
    `Delete template "${name}"?\n\nLibrary files it uses are kept. This cannot be undone.`,
    { title: 'Delete template?', confirmLabel: 'Delete' }
  );
  if (!ok) return;
  try {
    await storage.deleteTemplate(id);
  } catch (err) {
    setStatus(`Could not delete template: ${err?.message || err}`);
    return;
  }
  await templatesChanged();
  setStatus(`Deleted template "${name}".`);
});

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.hidden = true;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// One file with the template and every Library file it uses (base64), so it can move between installs.
async function exportTemplateBundle(id) {
  let template = null;
  try { template = await storage.getTemplate(id); } catch {}
  if (!template) {
    toast('Template not found.', { error: true });
    return;
  }
  const say = (msg, opts) => (currentView === 'bumps' ? setStatus(msg) : toast(msg, opts));
  say(`Packing template "${template.name}"…`);
  const record = structuredClone(template);
  delete record.id;
  const ids = templateAssetIds(record);
  const library = ids.length ? await storage.listAssets().catch(() => []) : [];
  const assets = [];
  const missing = [];
  for (const assetId of ids) {
    const meta = library.find((a) => a.id === assetId);
    if (!meta) { missing.push(assetId); continue; }
    try {
      const blob = await storage.getAssetBlob(assetId);
      const dataUrl = await blobToDataUrl(blob);
      assets.push({
        id: meta.id,
        kind: meta.kind,
        name: meta.name,
        ext: meta.ext,
        mime: meta.mime,
        size: meta.size,
        data: dataUrl.slice(dataUrl.indexOf(',') + 1),
      });
    } catch {
      missing.push(meta.name);
    }
  }
  const bundle = {
    kind: TEMPLATE_BUNDLE_KIND,
    version: TEMPLATE_VERSION,
    exportedAt: new Date().toISOString(),
    template: record,
    assets,
  };
  downloadBlob(new Blob([JSON.stringify(bundle)], { type: 'application/json' }), `${slugifyTemplateName(record.name)}.ahoy.json`);
  const files = assets.length ? ` with ${assets.length} file${assets.length === 1 ? '' : 's'}` : '';
  say(missing.length
    ? `Exported "${record.name}"${files}. ${missing.length} file${missing.length === 1 ? ' was' : 's were'} missing from the Library and left out.`
    : `Exported template "${record.name}"${files}.`, { error: missing.length > 0 });
}

function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: type || 'application/octet-stream' });
}

// Uploads a bundle's files (reusing ones already in the Library) and returns the template with ids remapped.
async function unpackTemplateBundle(bundle) {
  const record = structuredClone(bundle.template);
  const library = await storage.listAssets().catch(() => []);
  const idMap = {};
  const failed = [];
  for (const a of bundle.assets || []) {
    const existing = library.find((x) => x.id === a.id && x.size === a.size);
    if (existing) { idMap[a.id] = existing.id; continue; }
    try {
      const file = new File([base64ToBlob(a.data, a.mime)], `${a.name}.${a.ext}`, { type: a.mime || '' });
      const { assets } = await storage.uploadAssets([file]);
      if (assets[0]) idMap[a.id] = assets[0].id;
      else failed.push(a.name);
    } catch {
      failed.push(a.name);
    }
  }
  return { record: remapTemplateAssets(record, idMap), failed };
}

async function importTemplateFile(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return { error: 'Could not read template file.' };
  }
  let record = data;
  let failed = [];
  if (data?.kind === TEMPLATE_BUNDLE_KIND && data.template) {
    if (!isValidTemplateData(data.template)) return { error: 'Not a valid Ahoy template file.' };
    ({ record, failed } = await unpackTemplateBundle(data));
  } else if (!isValidTemplateData(data)) {
    return { error: 'Not a valid Ahoy template file.' };
  }
  record = { ...record, name: normalizeTemplateName(record.name) };
  const saved = await storeTemplate(record);
  if (!saved) return { cancelled: true };
  return { saved, failed };
}

function openTemplateImport() {
  templateImportFile?.click();
}

btnExportTemplate?.addEventListener('click', () => {
  const id = templateSelect?.value;
  if (id) exportTemplateBundle(id);
});

btnImportTemplate?.addEventListener('click', openTemplateImport);

templateImportFile?.addEventListener('change', async () => {
  const file = templateImportFile.files?.[0];
  templateImportFile.value = '';
  if (!file) return;
  const say = (msg, opts) => (currentView === 'bumps' ? setStatus(msg) : toast(msg, opts));
  say(`Importing ${file.name}…`);
  try {
    const { saved, failed, error, cancelled } = await importTemplateFile(file);
    if (error) { say(error, { error: true }); return; }
    if (cancelled) { say('Import cancelled.'); return; }
    await loadUserFonts();
    refreshFontPickers();
    await templatesChanged(saved.id);
    if (currentView === 'library') libraryUi.renderMedia();
    say(failed.length
      ? `Imported "${saved.name}", but couldn't add ${failed.join(', ')} to the Library.`
      : `Imported template "${saved.name}".`, { error: failed.length > 0 });
  } catch (err) {
    say(`Could not import template: ${err?.message || err}`, { error: true });
  }
});

function templateMigrationState() {
  try { return localStorage.getItem(TEMPLATE_MIGRATION_KEY) || ''; } catch { return ''; }
}

function setTemplateMigrationState(v) {
  try { localStorage.setItem(TEMPLATE_MIGRATION_KEY, v); } catch {}
}

async function browserTemplatesToMigrate() {
  if (!storage.isServer() || templateMigrationState() === 'done') return 0;
  return (await storage.listBrowserTemplates()).length;
}

async function migrateBrowserTemplates() {
  const list = await storage.listBrowserTemplates();
  if (!list.length) {
    setTemplateMigrationState('done');
    return;
  }
  toast(`Importing ${list.length} template${list.length === 1 ? '' : 's'}…`, { ms: 60000 });
  const existing = new Set((await storage.listTemplates()).map((t) => t.name.toLowerCase()));
  let imported = 0;
  const problems = [];
  for (const t of list) {
    let name = normalizeTemplateName(t.name);
    if (existing.has(name.toLowerCase())) name = normalizeTemplateName(`${name} (browser)`);
    try {
      const saved = await storeTemplate({ ...t, name }, { confirmReplace: false });
      if (saved) {
        imported++;
        existing.add(saved.name.toLowerCase());
      }
    } catch (err) {
      problems.push(`${t.name}: ${err?.message || err}`);
    }
  }
  if (!problems.length) setTemplateMigrationState('done');
  await templatesChanged();
  toast(problems.length
    ? `Imported ${imported}; failed: ${problems.join('; ')}`
    : `Imported ${imported} template${imported === 1 ? '' : 's'} to the server. The browser copies are kept as a backup.`,
  { error: problems.length > 0, ms: 7000 });
}

async function offerBrowserTemplateMigration() {
  if (templateMigrationState()) return;
  const count = await browserTemplatesToMigrate();
  if (!count) return;
  setTemplateMigrationState('asked');
  const ok = await showConfirm(
    `Found ${count} template${count === 1 ? '' : 's'} saved only in this browser.\n\nImport ${count === 1 ? 'it' : 'them'} to the Ahoy server so ${count === 1 ? 'it shows' : 'they show'} up in the Library? Any media ${count === 1 ? 'it uses' : 'they use'} is added to the Library too.`,
    { title: 'Import browser templates?', confirmLabel: 'Import', cancelLabel: 'Not now' },
  );
  if (ok) await migrateBrowserTemplates();
  else setStatus('You can import browser templates later from Library → Templates.');
}

btnLoadExample.addEventListener('click', async () => {
  if (cards.length) {
    const ok = await showConfirm(
      'Your current cards will be replaced.\n\nAudio and background will stay.',
      { title: 'Load example?', confirmLabel: 'Load example' }
    );
    if (!ok) return;
  }
  await clearProjectStorage();
  loadExampleCards();
});

btnClear.addEventListener('click', async () => {
  if (!cards.length) return;
  const ok = await showConfirm(
    'Your cards will be lost.\n\nAudio and background will stay.',
    { title: 'Clear cards?', confirmLabel: 'Clear cards' }
  );
  if (!ok) return;
  if (isShowingExportResult()) returnToEditor();
  cards.forEach(revokeCardImage);
  cards = [];
  selectedCardIndex = null;
  lastSelectedCardIndex = null;
  await clearProjectStorage();
  renderCardsUI();
  drawFrame(0);
});

btnClearAll?.addEventListener('click', async () => {
  if (!projectHasContent()) return;
  const ok = await showConfirm(
    'Cards, audio, and background will be lost.',
    { title: 'Clear all?', confirmLabel: 'Clear all' }
  );
  if (!ok) return;
  if (isShowingExportResult()) returnToEditor();
  clearAudio({ skipSave: true });
  clearBackground({ skipSave: true });
  cards.forEach(revokeCardImage);
  cards = [];
  selectedCardIndex = null;
  lastSelectedCardIndex = null;
  artworkUi?.reset();
  syncOptionTabDots();
  await clearProjectStorage();
  const brand = brandUi?.getBrand();
  if (brand) applyBrandStyle(brand, { save: false });
  renderCardsUI();
  drawFrame(0);
  setStatus(brand
    ? 'Cleared, with your brand font and colors. Add a card, load a template, or load the example to start.'
    : 'Cleared. Add a card, load a template, or load the example to start.');
});

// MediaRecorder's default bitrate (about 0.4 Mbps at 1080p in Chrome) starves the keyframe it
// inserts every 100 frames, so a detailed background visibly blurs at each one (6.7s into the
// example). Ask for a high bitrate and one keyframe for the whole bump; browsers that don't know
// the keyframe options ignore them.
function recorderOptions(mimeType) {
  const { w, h, fps } = getSettings();
  const opts = {
    videoBitsPerSecond: Math.round(clamp(w * h * fps * 0.2, 4e6, 40e6)),
    audioBitsPerSecond: 192000,
    videoKeyFrameIntervalDuration: Math.ceil((totalDuration() + 2) * 1000),
  };
  if (mimeType) opts.mimeType = mimeType;
  return opts;
}

/* ---- Progress bar fix ---- */
async function recordCanvasToBlob({ mimeType, includeAudio }) {
  const { fps } = getSettings();
  isExporting = true;
  try {
    drawFrame(0);

    const stream = canvas.captureStream(fps);

    let audioWasStarted = false;
    if (includeAudio && audioPlayer?.src && typeof audioPlayer.captureStream === 'function') {
      try {
        audioPlayer.currentTime = 0;
        await audioPlayer.play();
        audioWasStarted = true;

        const astream = audioPlayer.captureStream();
        for (const track of astream.getAudioTracks()) stream.addTrack(track);
      } catch {
        log('Audio captureStream failed, continuing without embedded audio...');
      }
    }

    const recorder = new MediaRecorder(stream, recorderOptions(mimeType));
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

    let resolveStop;
    const stopped = new Promise((res) => resolveStop = res);
    recorder.onstop = () => resolveStop();

    if (bg.type === 'video' && bg.el) {
      try { bg.el.currentTime = 0; } catch {}
      try { await bg.el.play(); } catch {}
    }

    recorder.start(200);

    const dur = totalDuration();
    const startMs = performance.now();

    setStatus('Recording...');
    while (true) {
      const t = (performance.now() - startMs) / 1000;
      drawFrame(t);

      const p = clamp(t / dur, 0, 1);
      setProgress(p * 0.9);
      setStatus(`Recording... ${t.toFixed(1)} / ${dur.toFixed(1)}s`);

      if (t >= dur) break;
      await new Promise(r => setTimeout(r, 0));
    }

    recorder.stop();
    await stopped;

    if (audioWasStarted) {
      try { audioPlayer.pause(); audioPlayer.currentTime = 0; } catch {}
    }

    return new Blob(chunks, { type: mimeType || 'video/webm' });
  } finally {
    isExporting = false;
    pauseBgVideoForIdle();
  }
}

/* ---- FFmpeg ---- */
async function fetchWithProgress(url, label, timeoutMs = 120000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    setStatus(label);
    const res = await fetch(url, { signal: ctrl.signal, cache: 'force-cache' });
    if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${url}`);
    const buf = await res.arrayBuffer();
    return { buf, total: buf.byteLength };
  } finally { clearTimeout(t); }
}

async function toBlobURL(url, mimeType, label) {
  const { buf } = await fetchWithProgress(url, label || `Downloading ${url}`);
  const blob = new Blob([buf], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function loadFFmpegModule() {
  try {
    const local = await import('./vendor/ffmpeg-esm/index.js');
    return local.FFmpeg;
  } catch {
    const cdn = await import('https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm/index.js');
    return cdn.FFmpeg;
  }
}

async function vendorFfmpegAvailable() {
  try {
    const res = await fetch('./vendor/ffmpeg-core.js', { method: 'HEAD', cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

function loadFfmpegWithTimeout(ffmpegInstance, config, timeoutMs = 120000) {
  return Promise.race([
    ffmpegInstance.load(config),
    new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(
          `FFmpeg init timed out after ${timeoutMs / 1000}s. Use the Docker image for server-side export, or try Chrome or Edge.`
        ));
      }, timeoutMs);
    }),
  ]);
}

async function loadFFmpegIfNeeded() {
  if (ffmpegLoaded) return;

  setProgress(0);
  if (logEl) logEl.textContent = '';
  setStatus('Loading ffmpeg-core (first time only)...');

  const FFmpeg = await loadFFmpegModule();
  ffmpeg = new FFmpeg();
  ffmpeg.on('log', ({ message }) => log(message));
  ffmpeg.on('progress', ({ progress }) => {
    if (typeof progress === 'number') setProgress(0.9 + progress * 0.1);
  });

  let loadConfig;
  if (await vendorFfmpegAvailable()) {
    loadConfig = {
      workerURL: './vendor/ffmpeg-esm/worker.js',
      classWorkerURL: './vendor/ffmpeg-esm/worker.js',
      coreURL: './vendor/ffmpeg-core.js',
      wasmURL: './vendor/ffmpeg-core.wasm',
    };
  } else {
    const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd';
    const ffBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm';
    const workerURL = await toBlobURL(`${ffBase}/worker.js`, 'text/javascript', 'Downloading worker.js...');
    const coreURL = await toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript', 'Downloading ffmpeg-core.js...');
    const wasmURL = await toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm', 'Downloading ffmpeg-core.wasm...');
    loadConfig = { workerURL, classWorkerURL: workerURL, coreURL, wasmURL };
  }

  setStatus('Initializing ffmpeg (compiling wasm)...');
  log(`crossOriginIsolated=${crossOriginIsolated}`);
  await loadFfmpegWithTimeout(ffmpeg, loadConfig);

  ffmpegLoaded = true;
  setProgress(0);
  setStatus('ffmpeg loaded.');
}

function pickMp4Mime() {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4'
  ];
  for (const c of candidates) { try { if (MediaRecorder.isTypeSupported(c)) return c; } catch {} }
  return '';
}

function pickWebmMime() {
  const candidates = ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
  for (const c of candidates) { if (MediaRecorder.isTypeSupported(c)) return c; }
  return '';
}

function fileExt(name) {
  const m = (name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : 'bin';
}

let serverMuxAvailableCache = null;

async function isServerMuxAvailable() {
  if (serverMuxAvailableCache !== null) return serverMuxAvailableCache;
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    serverMuxAvailableCache = res.ok;
  } catch {
    serverMuxAvailableCache = false;
  }
  return serverMuxAvailableCache;
}

async function muxToMp4OnServer(webmBlob, audioFileObjOrNull) {
  setStatus('Converting to MP4 on server...');
  const form = new FormData();
  form.append('video', webmBlob, 'bump.webm');
  if (audioFileObjOrNull) {
    form.append('audio', audioFileObjOrNull, audioFileObjOrNull.name || 'audio.bin');
  }
  const res = await fetch('/api/mux-mp4', { method: 'POST', body: form });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Server mux failed (${res.status})`);
  }
  setProgress(0.95);
  return await res.blob();
}

async function muxToMp4(webmBlob, audioFileObjOrNull) {
  if (await isServerMuxAvailable()) {
    return muxToMp4OnServer(webmBlob, audioFileObjOrNull);
  }

  await loadFFmpegIfNeeded();
  setStatus('Converting to MP4 in browser...');

  const webmData = new Uint8Array(await webmBlob.arrayBuffer());
  await ffmpeg.writeFile('input.webm', webmData);

  if (audioFileObjOrNull) {
    const ext = fileExt(audioFileObjOrNull.name);
    const audioName = `music.${ext}`;
    const audioData = new Uint8Array(await audioFileObjOrNull.arrayBuffer());
    await ffmpeg.writeFile(audioName, audioData);

    await ffmpeg.exec([
      '-i', 'input.webm',
      '-i', audioName,
      '-c:v', 'mpeg4',
      '-q:v', '2',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      'output.mp4',
    ]);
  } else {
    await ffmpeg.exec([
      '-i', 'input.webm',
      '-c:v', 'mpeg4',
      '-q:v', '2',
      '-pix_fmt', 'yuv420p',
      'output.mp4',
    ]);
  }

  const out = await ffmpeg.readFile('output.mp4');
  return new Blob([out.buffer], { type: 'video/mp4' });
}

// The loaded audio as a File for export, whether it came from the Library, a restored draft or memory.
async function getExportAudioFile() {
  const src = getAudioPersistSrc();
  if (!src) return null;
  let blob;
  if (audioSource?.assetId) {
    try { blob = await storage.getAssetBlob(audioSource.assetId); } catch { blob = null; }
  }
  if (!blob) blob = await (await fetch(src)).blob();
  const ext = audioSource?.ext || EXT_BY_MIME[String(blob.type).toLowerCase()] || 'bin';
  return new File([blob], `audio.${ext}`, { type: blob.type });
}

btnExport.addEventListener('click', async () => {
  if (!isProjectValid()) return;

  stopPreview();
  deselectCard();

  returnToEditor();

  if (logEl) logEl.textContent = '';
  setProgress(0);
  setStatus('Starting export...');

  btnPreview.disabled = true;
  btnExport.disabled = true;
  btnStop.disabled = true;

  try {
    const audio = await getExportAudioFile();

    const mp4Mime = pickMp4Mime();
    const canEmbedAudio = !!(audio && typeof audioPlayer.captureStream === 'function');
    let mp4;

    // The server's x264 pass is much sharper than the browsers' built-in MP4 encoders and always
    // gives Plex AAC audio, so the direct MP4 recording is only for browser-only setups.
    if (mp4Mime && !(await isServerMuxAvailable())) {
      const mp4Direct = await recordCanvasToBlob({ mimeType: mp4Mime, includeAudio: canEmbedAudio });
      if (canEmbedAudio) mp4 = mp4Direct;
      else {
        if (audio) {
          const webmForMux = await recordCanvasToBlob({ mimeType: pickWebmMime(), includeAudio: false });
          mp4 = await muxToMp4(webmForMux, audio);
        } else mp4 = mp4Direct;
      }
    } else {
      const webm = await recordCanvasToBlob({ mimeType: pickWebmMime(), includeAudio: false });
      mp4 = await muxToMp4(webm, audio);
    }

    const url = URL.createObjectURL(mp4);

    showExportResult(url);

    const name = getExportName();
    let fileName = exportFileName(name);
    let savedNote = '';
    let outputPath = null;
    let artFiles = [];
    let art = null;
    try {
      setStatus('Making the poster and background...');
      art = await artworkUi.exportFiles();
    } catch (err) {
      console.warn('Could not make artwork', err);
      savedNote += ` The poster and background couldn't be made (${err?.message || err}).`;
    }
    try {
      setStatus('Saving to Exports...');
      const { export: saved, outputError } = await storage.saveExport(mp4, name, art);
      fileName = saved.fileName || fileName;
      outputPath = saved.outputPath || null;
      artFiles = saved.artFiles || [];
      savedNote = ' Saved to Library → Exports.';
      if (outputError) savedNote += ` Output folder failed (${outputError}), so it was downloaded instead.`;
      if (currentView === 'library') libraryUi.renderExports();
    } catch (err) {
      console.warn('Could not save export', err);
      savedNote = ` Could not save it to Exports (${err?.message || err}); the download still worked.`;
    }

    downloadLink.href = url;
    downloadLink.download = fileName;
    setProgress(1);
    // With an output folder the server copy is the deliverable; only download when it wasn't written there.
    if (outputPath) {
      const withArt = artFiles.length ? `, with ${artFiles.join(' and ')} beside it` : '';
      setStatus(`Done: saved ${fileName} to ${outputPath}${withArt}. Download a copy from Library → Exports.${savedNote}`);
      toast(`Saved ${fileName} to the output folder.`, {
        ms: 9000,
        action: { label: 'View in Exports', onClick: goToExports, help: 'Open Library → Exports, where you can download a copy of this export.' },
      });
    } else if (art) {
      // Unzipped into a Plex movie library, this is a ready "Title (Year)" folder.
      const folder = fileName.replace(/\.mp4$/i, '');
      const nfoName = fileName.replace(/\.mp4$/i, '.nfo');
      const zipFiles = [
        { name: `${folder}/${fileName}`, blob: mp4 },
        { name: `${folder}/poster.${art.poster.ext}`, blob: art.poster.blob },
      ];
      if (art.nfo) zipFiles.push({ name: `${folder}/${nfoName}`, blob: art.nfo.blob });
      const zip = await makeZip(zipFiles);
      downloadBlob(zip, `${folder}.zip`);
      const extras = art.nfo ? `, poster.${art.poster.ext}, and metadata` : ` and poster.${art.poster.ext}`;
      setStatus(`Done: ${folder}.zip (the video${extras}).${savedNote}`);
    } else {
      downloadLink.click();
      setStatus(`Done: ${fileName}.${savedNote}`);
    }
  } catch (err) {
    console.error(err);
    const msg = String(err?.message || err);
    setStatus(msg.includes('timed out') ? msg : 'Export failed. Try Chrome or Edge if Firefox hangs on export.');
    log(msg);
    setProgress(0);
  } finally {
    updateActionButtons();
  }
});

for (const el of [fontFamilyEl, fontSizeEl]) {
  el?.addEventListener('input', syncCardTextStyles);
  el?.addEventListener('change', syncCardTextStyles);
}

for (const el of [
  fpsSel, fontFamilyEl, fontSizeEl, enableFadeEl, enableGrainEl,
  bgFitEl, bgDimEl, bgMutePreviewEl, bgLoopEl, textColorEl, bgColorEl
]) {
  if (!el) continue;
  el.addEventListener('change', () => { updateMeta(); refreshCanvasFromSettings(); scheduleSaveProject(); });
  el.addEventListener('input',  () => { updateMeta(); refreshCanvasFromSettings(); scheduleSaveProject(); });
}

exportTitleEl?.addEventListener('input', () => { syncExportNameHint(); artworkUi?.render(); scheduleSaveProject(); });

resolutionSel?.addEventListener('change', () => {
  scaleFontSizeOnResolutionChange();
  updateMeta();
  refreshCanvasFromSettings();
  scheduleSaveProject();
});

// ---- top-level views ----

function viewFromHash() {
  const name = (location.hash || '').replace(/^#\/?/, '');
  return VIEWS.includes(name) ? name : 'bumps';
}

function setView(name, { updateHash = true, focus = false } = {}) {
  if (!VIEWS.includes(name)) name = 'bumps';
  const changed = name !== currentView;
  if (changed && currentView === 'bumps' && isPreviewing) stopPreview();
  currentView = name;
  for (const tab of appNavTabs) {
    const active = tab.dataset.view === name;
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
    tab.tabIndex = active ? 0 : -1;
    tab.classList.toggle('appNavTab-active', active);
    if (active && focus) tab.focus();
  }
  document.querySelectorAll('.appView').forEach((v) => { v.hidden = v.dataset.view !== name; });
  if (bumpsActions) bumpsActions.hidden = name !== 'bumps';
  if (appFooter) appFooter.hidden = name !== 'bumps';
  if (updateHash) {
    const hash = name === 'bumps' ? '' : `#/${name}`;
    if (location.hash !== hash) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
  }
  libraryUi?.setVisible(name === 'library');
  if (name === 'settings') renderSettings();
  if (changed && name === 'bumps' && !isPreviewing) refreshEditView();
  if (changed) window.scrollTo({ top: 0 });
}

function initViews() {
  for (const tab of appNavTabs) {
    tab.addEventListener('click', () => setView(tab.dataset.view));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const i = appNavTabs.indexOf(tab);
      const next = appNavTabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + appNavTabs.length) % appNavTabs.length];
      setView(next.dataset.view, { focus: true });
    });
  }
  window.addEventListener('hashchange', () => setView(viewFromHash(), { updateHash: false }));
  setView(viewFromHash(), { updateHash: false });
}

// ---- settings ----

function setSettingsStatus(msg, { error = false } = {}) {
  settingsOutputStatus.textContent = msg;
  settingsOutputStatus.classList.toggle('settingsStatus-error', error);
}

function describeOutputSettings(s) {
  if (!s.outputRootAvailable) {
    return {
      msg: `Current status: ${s.outputRoot} isn't available, so exports download to your browser. With Docker, map a host folder to ${s.outputRoot} in your compose file and recreate the container; running the server directly, create the folder or set OUTPUT_DIR.`,
      error: true,
    };
  }
  if (!s.outputFolder) {
    return { msg: `Current status: No folder saved yet, so exports download to your browser. Enter a path inside ${s.outputRoot} above and Save.`, error: true };
  }
  return { msg: `Current status: Exports are saved to ${s.outputFolder}.` };
}

function setOutputTestResult(msg, ok) {
  if (!settingsOutputTest) return;
  settingsOutputTest.hidden = !msg;
  settingsOutputTest.textContent = msg || '';
  settingsOutputTest.classList.toggle('settingsStatus-ok', !!msg && ok);
  settingsOutputTest.classList.toggle('settingsStatus-error', !!msg && !ok);
}

// Ahoy server mode needs a saved folder; until then the path box is marked and setup can't move on.
function outputFolderMissing() {
  return storage.isServer() && !!serverSettings && !serverSettings.outputFolder;
}

function syncOutputControls() {
  const s = serverSettings;
  const missing = outputFolderMissing();
  settingsOutputFolder.classList.toggle('settingsInvalid', missing);
  settingsOutputFolder.setAttribute('aria-invalid', missing ? 'true' : 'false');
  settingsOutputRequired.hidden = !missing;
  if (s) {
    const { msg, error } = describeOutputSettings(s);
    setSettingsStatus(msg, { error });
  }
  syncExportNameHint();
  brandUi?.refreshStepGate();
}

function renderStorageMode() {
  const found = storage.hasServer();
  const mode = storage.getBackend();
  if (storageStatus) {
    if (mode === 'server') storageStatus.textContent = `Current mode: Ahoy server, connected to ${location.host}.`;
    else if (found) storageStatus.textContent = `Current mode: Browser only. An Ahoy server is running at ${location.host}; choose Ahoy server to use it.`;
    else storageStatus.textContent = 'Current mode: Browser only. No Ahoy server detected.';
  }
  for (const card of document.querySelectorAll('.storageMode')) {
    const current = card.dataset.mode === mode;
    const radio = card.querySelector('input[type=radio]');
    radio.checked = current;
    radio.disabled = card.dataset.mode === 'server' && !found;
    card.classList.toggle('storageMode-current', current);
    card.classList.toggle('storageMode-disabled', radio.disabled);
    card.querySelector('.storageCurrent').hidden = !current;
  }
  if (storageServerSetup) storageServerSetup.hidden = found;
  if (outputSection) outputSection.hidden = mode !== 'server';
}

const MODE_SWITCH_KEY = 'ahoy-mode-switched';

async function switchStorageMode(mode) {
  if (mode === storage.getBackend() || (mode === 'server' && !storage.hasServer())) return;
  const toBrowser = mode === 'browser';
  const ok = await showConfirm(
    toBrowser
      ? 'Every browser using this server will keep its own Library, templates and exports, and exports will download. What is on the server now stays there and comes back if you switch back. Your brand carries over, except the logo. The page reloads; your draft is kept.'
      : "The Library, templates and exports on the server are used and shared by every browser and device; what's in this browser stays here (templates can be imported from Library → Templates). Your brand carries over, except the logo. The page reloads; your draft is kept.",
    {
      title: toBrowser ? 'Switch to Browser only?' : 'Switch to Ahoy server?',
      confirmLabel: toBrowser ? 'Switch to Browser only' : 'Switch to Ahoy server',
    },
  );
  if (!ok) { renderStorageMode(); return; }
  try {
    clearTimeout(saveProjectTimer);
    await saveProjectToStorage();
    await brandUi.flush();
    const app = await storage.getAppSettings();
    await storage.setStorageMode(mode, app);
  } catch (err) {
    renderStorageMode();
    toast(`Could not switch: ${err?.message || err}`, { error: true });
    return;
  }
  try { sessionStorage.setItem(MODE_SWITCH_KEY, brandUi.isWizardOpen() ? 'wizard' : 'settings'); } catch {}
  location.reload();
}

for (const radio of document.querySelectorAll('input[name="storageMode"]')) {
  radio.addEventListener('change', () => { if (radio.checked) switchStorageMode(radio.value); });
}
// The whole card picks its mode, not just the radio and title.
for (const card of document.querySelectorAll('.storageMode')) {
  card.addEventListener('click', (e) => {
    if (e.target.closest('a, label, input')) return;
    const radio = card.querySelector('input[type=radio]');
    if (!radio.disabled && !radio.checked) radio.click();
  });
}

async function renderSettings() {
  renderStorageMode();
  if (!settingsOutputForm || !storage.isServer()) {
    brandUi?.refreshStepGate();
    return;
  }
  try {
    serverSettings = await storage.getServerSettings();
  } catch (err) {
    setSettingsStatus(`Could not load settings: ${err?.message || err}`, { error: true });
    return;
  }
  if (document.activeElement !== settingsOutputFolder) settingsOutputFolder.value = serverSettings.outputFolder || '';
  settingsOutputFolder.placeholder = `${serverSettings.outputRoot} or ${serverSettings.outputRoot}/bumps`;
  syncOutputControls();
}

settingsOutputForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const value = settingsOutputFolder.value.trim();
  btnSaveOutputFolder.disabled = true;
  btnTestOutputFolder.disabled = true;
  setOutputTestResult(value ? 'Testing…' : '', true);
  try {
    const r = await storage.saveOutputFolder(value);
    serverSettings = r.settings;
    settingsOutputFolder.value = serverSettings.outputFolder || '';
    if (value) {
      setOutputTestResult(r.message, true);
      toast(`Output folder saved. Exports are saved to ${serverSettings.outputFolder}.`);
    } else {
      setOutputTestResult('');
      toast('Output folder cleared. Exports download to your browser until you save a folder.');
      settingsOutputFolder.focus();
    }
    syncOutputControls();
  } catch (err) {
    setOutputTestResult(err?.message || String(err), false);
    syncOutputControls();
  } finally {
    btnSaveOutputFolder.disabled = false;
    btnTestOutputFolder.disabled = false;
  }
});

const RESET_KEY = 'ahoy-setup-reset';

btnResetSetup?.addEventListener('click', async () => {
  const ok = await showConfirm(
    "Your brand (name, logo choice, colors, font and sign-off), Storage Mode and output folder are cleared, and setup opens again as if Ahoy were new. Your Library, templates, exports and current draft are NOT deleted. The page reloads.",
    { title: 'Reset setup?', confirmLabel: 'Reset setup' },
  );
  if (!ok) return;
  try {
    clearTimeout(saveProjectTimer);
    await saveProjectToStorage();
    await storage.resetSetup();
  } catch (err) {
    toast(`Could not reset setup: ${err?.message || err}`, { error: true });
    return;
  }
  try { sessionStorage.setItem(RESET_KEY, '1'); } catch {}
  location.replace(location.pathname + location.search);
});

btnTestOutputFolder?.addEventListener('click', async () => {
  const value = settingsOutputFolder.value.trim();
  if (!value) { setOutputTestResult('Folder path is required.', false); settingsOutputFolder.focus(); return; }
  btnTestOutputFolder.disabled = true;
  setOutputTestResult('Testing…', true);
  try {
    const r = await storage.testOutputFolder(value);
    setOutputTestResult(r.message, true);
  } catch (err) {
    setOutputTestResult(err?.message || String(err), false);
  } finally {
    btnTestOutputFolder.disabled = false;
  }
});

// ---- library hooks ----

function describeAssetUse(asset) {
  if (asset.kind === 'font') {
    return fontUsageCount(userFontStack(asset.id)) ? 'Text using this font will switch back to the default font.' : '';
  }
  const used = cards.some((c) => c.image?.assetId === asset.id)
    || audioSource?.assetId === asset.id
    || bg.assetId === asset.id;
  const notes = [];
  if (used) notes.push('Your current bump uses it. It keeps working until you reload, then shows as missing.');
  if (brandUi?.usesAsset(asset.id)) notes.push("It's your brand logo; you'll need to choose a new one in Settings → Brand.");
  return notes.join('\n\n');
}

function initLibrary() {
  libraryUi = initLibraryUi({
    showConfirm,
    showPrompt,
    fontStackForAsset: userFontStack,
    describeAssetUse,
    onAssetsAdded: addFontAssets,
    onAssetRenamed(asset) {
      const font = userFonts.find((f) => f.id === asset.id);
      if (font) {
        font.name = asset.name;
        sortUserFonts();
        refreshFontPickers();
      }
    },
    onAssetDeleted(asset) {
      if (asset.kind === 'font') forgetUserFont(asset.id);
      brandUi?.onAssetDeleted(asset.id);
    },
    loadTemplate: loadTemplateById,
    exportTemplate: exportTemplateBundle,
    importTemplate: openTemplateImport,
    browserTemplatesToMigrate,
    migrateBrowserTemplates,
    onTemplatesChanged: () => templatesChanged(),
  });
}

function initArtwork() {
  artworkUi = initArtworkUi({
    getBumpTitle: () => getExportName().title,
    getExportMeta: () => getExportName(),
    getBrand: () => brandUi?.getBrand(),
    getStyle: () => ({ background: bgColorEl.value, text: textColorEl.value, fontFamily: fontFamilyEl.value }),
    chooseImage: (anchor, title) => acquireMedia(anchor, { kinds: ['image'], title }),
    onChange: () => { syncOptionTabDots(); scheduleSaveProject(); },
  });
}

function initBrand() {
  brandUi = initBrandUi({
    fillFontSelect,
    defaultFontStack: DEFAULT_FONT_STACK,
    chooseImage: (anchor) => acquireMedia(anchor, { kinds: ['image'], title: 'Choose a logo or mascot' }),
    addFontsFromChoice: (anchor) => chooseFont(anchor, { setTextStyle: false }),
    renderOutputSettings: () => renderSettings(),
    onBrandChanged: () => { artworkUi?.render(); },
    storageStepBlocked: outputFolderMissing,
    onSetupFinished(brand, before) {
      if (!brand) {
        toast('Setup finished. Add your brand any time in Settings → Brand.');
        return;
      }
      toast('Setup finished. New bumps start with your brand.', {
        ms: 9000,
        action: {
          label: 'Apply to this bump',
          onClick: () => {
            setView('bumps');
            setStatus(describeBrandApply(applyBrandToBump(brand, { previous: [before] })));
          },
          help: 'Also give the bump you have open your brand: font and colors, your logo in place of your old logo, and your sign-off name in place of the old one. Other cards and media are not changed.',
        },
      });
    },
  });
}

async function initApp() {
  initHelp();
  await storage.detectBackend();
  initLibrary();
  initBrand();
  initArtwork();
  initOptionTabs();
  initFontPicker();
  try {
    await loadUserFonts();
  } catch (err) {
    log(`Could not load uploaded fonts: ${err?.message || err}`);
  }
  initFontResolutionTracking();
  syncBgVideoControls();
  syncAudioUi();
  syncBgUi();

  await brandUi.load();
  const restored = await loadProjectFromStorage();
  if (restored) bumpBrand = snapshotBrand(brandUi.getBrand());
  if (!restored) {
    loadExampleCards();
    const brand = brandUi.getBrand();
    if (brand) applyBrandStyle(brand);
  }

  initTemplatesPanel();
  await refreshTemplatesUi();
  syncGlobalFontPickerFromValue();
  if (storage.isServer()) {
    try { serverSettings = await storage.getServerSettings(); } catch {}
  }
  syncExportNameHint();
  initViews();

  updateMeta();
  updateActionButtons();
  setStatus(restored
    ? 'Restored your last draft. Double-click text in the preview to edit.'
    : 'Select a card, then drag text (gold) or image (blue) in the preview.');
  let switched = null;
  try { switched = sessionStorage.getItem(MODE_SWITCH_KEY); sessionStorage.removeItem(MODE_SWITCH_KEY); } catch {}
  if (switched) {
    toast(storage.isServer() ? 'Switched to Ahoy server.' : 'Switched to Browser only.');
    if (switched === 'wizard') {
      brandUi.openWizard({ atStorage: true });
      return;
    }
    setView('settings');
  }
  let reset = false;
  try { reset = !!sessionStorage.getItem(RESET_KEY); sessionStorage.removeItem(RESET_KEY); } catch {}
  if (reset) toast('Setup was reset. Your Library, templates and exports are still here.');
  if (brandUi.needsFirstRun()) {
    brandUi.openWizard();
    return;
  }
  await offerBrowserTemplateMigration();
}

function setupDeselectHandlers() {
  document.addEventListener('click', (e) => {
    if (selectedCardIndex == null || currentView !== 'bumps') return;
    if (e.target.closest('.cardItem')) return;
    if (e.target.closest('button, a')) return;
    if (e.target.closest('#canvas, .canvasWrapTop, #resultVideo, .canvasTextEdit, .sourceMenu, #assetPicker')) return;
    deselectCard();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || selectedCardIndex == null) return;
    if (canvasTextEditEl || !confirmDialog?.hidden || !promptDialog?.hidden || brandUi?.isWizardOpen()) return;
    if (libraryUi?.isPickerOpen()) return;
    if (document.activeElement?.closest?.('.cardItem')) document.activeElement.blur();
    deselectCard();
  });
}

function setOptionTab(name, { focus = false } = {}) {
  const tab = optionTabs.find((t) => t.dataset.tab === name) || optionTabs[0];
  if (!tab) return;
  for (const t of optionTabs) {
    const active = t === tab;
    t.setAttribute('aria-selected', active ? 'true' : 'false');
    t.tabIndex = active ? 0 : -1;
    t.classList.toggle('optionTab-active', active);
  }
  document.querySelectorAll('.optionPanel').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== tab.dataset.tab;
  });
  if (tab.dataset.tab === 'artwork') artworkUi?.render();
  if (focus) tab.focus();
  try { localStorage.setItem(OPTION_TAB_KEY, tab.dataset.tab); } catch {}
}

function syncOptionTabDots() {
  const dots = {
    audio: !!getAudioPersistSrc(),
    background: bg.type !== 'none',
    artwork: !!artworkUi?.hasReplacement(),
  };
  for (const [name, on] of Object.entries(dots)) {
    const dot = document.querySelector(`.optionTabDot[data-dot="${name}"]`);
    if (dot) dot.hidden = !on;
  }
}

function initOptionTabs() {
  let saved = null;
  try { saved = localStorage.getItem(OPTION_TAB_KEY); } catch {}
  setOptionTab(saved || 'text');
  for (const tab of optionTabs) {
    tab.addEventListener('click', () => setOptionTab(tab.dataset.tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const i = optionTabs.indexOf(tab);
      const next = optionTabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + optionTabs.length) % optionTabs.length];
      setOptionTab(next.dataset.tab, { focus: true });
    });
  }
}

setupCanvasEditHandlers();
setupDeselectHandlers();

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    clearTimeout(saveProjectTimer);
    saveProjectToStorage();
  }
});

initApp();