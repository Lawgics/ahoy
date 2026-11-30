import * as storage from './storage.js';
import { toast } from './library-ui.js';
import { setHelp } from './help.js';
import {
  emptyBrand, normalizeBrand, resolveCollectionTitle, extractPalette, rolesFromPalette, loadImage,
  DEFAULT_COLLECTION_TITLE,
} from './brand.js';

const $ = (sel) => document.querySelector(sel);
const SAVE_DELAY_MS = 500;

// deps: { chooseMedia, fillFontSelect, defaultFontStack, addFontsFromChoice, onBrandChanged, renderOutputSettings }
export function initBrandUi(deps) {
  const els = {
    status: $('#brandStatus'),
    serverName: $('#brandServerName'),
    collectionTitle: $('#brandCollectionTitle'),
    collectionPreview: $('#brandCollectionPreview'),
    logoBox: $('#brandLogoBox'),
    logoName: $('#brandLogoName'),
    btnLogo: $('#btnBrandLogo'),
    btnLogoClear: $('#btnBrandLogoClear'),
    palette: $('#brandPalette'),
    paletteEmpty: $('#brandPaletteEmpty'),
    colorBackground: $('#brandColorBackground'),
    colorText: $('#brandColorText'),
    colorAccent: $('#brandColorAccent'),
    btnColorsReset: $('#btnBrandColorsReset'),
    font: $('#brandFont'),
    btnAddFont: $('#btnBrandAddFont'),
    signOffName: $('#brandSignOffName'),
    btnRunSetup: $('#btnRunSetup'),
    choiceMenu: $('#choiceMenu'),
  };

  // null until something is saved; the editor treats that as "no brand".
  let saved = null;
  let brand = emptyBrand();
  let setupDone = false;
  let saveTimer = null;
  let logoUrl = null;
  let logoMissing = false;

  const textFields = ['serverName', 'collectionTitle', 'signOffName'];
  const colorFields = { background: 'colorBackground', text: 'colorText', accent: 'colorAccent' };

  function setStatus(msg, { error = false } = {}) {
    els.status.textContent = msg;
    els.status.classList.toggle('settingsStatus-error', error);
  }

  function renderCollectionPreview() {
    els.collectionPreview.textContent = resolveCollectionTitle(els.collectionTitle.value, els.serverName.value);
  }

  function renderLogo() {
    els.logoBox.replaceChildren();
    if (brand.logo && logoUrl) {
      const img = document.createElement('img');
      img.src = logoUrl;
      img.alt = brand.logo.name || 'Logo';
      els.logoBox.append(img);
      els.logoName.textContent = brand.logo.name || 'Logo';
    } else {
      const span = document.createElement('span');
      span.className = 'hint';
      span.textContent = brand.logo ? 'Missing' : 'No logo';
      els.logoBox.append(span);
      els.logoName.textContent = brand.logo
        ? `${brand.logo.name || 'Logo'} is no longer in the Library. Choose it again.`
        : 'No logo or mascot';
    }
    els.btnLogoClear.hidden = !brand.logo;
  }

  function renderPalette() {
    els.palette.replaceChildren(...brand.palette.map((hex) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'brandSwatch';
      b.style.background = hex;
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-label', `Logo color ${hex}`);
      b.dataset.hex = hex;
      setHelp(b, `Logo color ${hex}. Click to use it as the background, text or accent color.`);
      b.addEventListener('click', () => openSwatchMenu(b, hex));
      return b;
    }));
    els.paletteEmpty.hidden = brand.palette.length > 0;
    els.btnColorsReset.disabled = !brand.palette.length || !brand.colorsCustom;
  }

  function renderColors() {
    for (const [role, key] of Object.entries(colorFields)) els[key].value = brand.colors[role];
    els.btnColorsReset.disabled = !brand.palette.length || !brand.colorsCustom;
  }

  function refreshFontSelect() {
    deps.fillFontSelect(els.font, brand.fontFamily || deps.defaultFontStack);
  }

  function renderAll() {
    for (const f of textFields) {
      if (document.activeElement !== els[f]) els[f].value = f === 'collectionTitle' && brand[f] === DEFAULT_COLLECTION_TITLE ? '' : brand[f] || '';
    }
    renderCollectionPreview();
    renderLogo();
    renderPalette();
    renderColors();
    refreshFontSelect();
    setStatus(saved ? 'Saved.' : 'Not set up yet. Fill in anything below; it saves as you go.');
  }

  async function resolveLogo() {
    logoUrl = null;
    logoMissing = false;
    if (!brand.logo) return;
    try {
      logoUrl = await storage.resolveAssetUrl(brand.logo.assetId);
    } catch {
      logoUrl = null;
    }
    logoMissing = !logoUrl;
  }

  async function persist() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      const r = await storage.saveAppSettings({ brand });
      saved = r.brand;
      setStatus('Saved.');
      deps.onBrandChanged?.(getBrand());
    } catch (err) {
      setStatus(`Could not save your brand: ${err?.message || err}`, { error: true });
    }
  }

  function scheduleSave() {
    setStatus('Saving…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, SAVE_DELAY_MS);
  }

  async function flush() {
    if (saveTimer) await persist();
  }

  for (const f of textFields) {
    els[f].addEventListener('input', () => {
      brand[f] = els[f].value.trim();
      if (f === 'collectionTitle' && !brand[f]) brand[f] = DEFAULT_COLLECTION_TITLE;
      renderCollectionPreview();
      scheduleSave();
    });
  }

  for (const [role, key] of Object.entries(colorFields)) {
    els[key].addEventListener('input', () => {
      brand.colors[role] = els[key].value;
      brand.colorsCustom = true;
      els.btnColorsReset.disabled = !brand.palette.length;
      scheduleSave();
    });
  }

  els.btnColorsReset.addEventListener('click', () => {
    if (!brand.palette.length) return;
    brand.colors = rolesFromPalette(brand.palette);
    brand.colorsCustom = false;
    renderColors();
    scheduleSave();
    toast('Colors reset to the ones from your logo.');
  });

  els.font.addEventListener('change', () => {
    brand.fontFamily = els.font.value;
    scheduleSave();
  });

  els.btnAddFont.addEventListener('click', async () => {
    const font = await deps.addFontsFromChoice(els.btnAddFont);
    if (!font) return;
    brand.fontFamily = font.stack;
    refreshFontSelect();
    scheduleSave();
    toast(`${font.name} is now your brand font.`);
  });

  async function useLogo(asset) {
    brand.logo = { assetId: asset.assetId, name: asset.name };
    logoUrl = asset.url;
    logoMissing = false;
    try {
      const img = await loadImage(asset.url);
      brand.palette = extractPalette(img);
    } catch {
      brand.palette = [];
    }
    if (brand.palette.length) {
      brand.colors = rolesFromPalette(brand.palette);
      brand.colorsCustom = false;
    }
    renderLogo();
    renderPalette();
    renderColors();
    await persist();
    toast(brand.palette.length ? 'Logo saved. Colors were picked from it; change any of them below.' : 'Logo saved.');
  }

  els.btnLogo.addEventListener('click', async () => {
    const media = await deps.chooseImage(els.btnLogo);
    if (!media) return;
    if (!media.assetId) {
      toast("That file couldn't be saved to the Library, so it can't be your logo. Try again.", { error: true });
      return;
    }
    await useLogo(media);
  });

  els.btnLogoClear.addEventListener('click', async () => {
    brand.logo = null;
    logoUrl = null;
    renderLogo();
    await persist();
  });

  // ---- swatch menu ----
  let menuCleanup = null;
  function closeSwatchMenu(focusAnchor) {
    if (!menuCleanup) return;
    const fn = menuCleanup;
    menuCleanup = null;
    fn(focusAnchor);
  }

  function openSwatchMenu(anchor, hex) {
    closeSwatchMenu(false);
    const menu = els.choiceMenu;
    const roles = [['background', 'Use as background'], ['text', 'Use as text color'], ['accent', 'Use as accent']];
    menu.replaceChildren(...roles.map(([role, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      setHelp(b, `Set the brand ${role === 'text' ? 'text' : role} color to ${hex}.`);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        brand.colors[role] = hex;
        brand.colorsCustom = true;
        renderColors();
        scheduleSave();
        closeSwatchMenu(true);
      });
      return b;
    }));
    menu.hidden = false;
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - mw - 8))}px`;
    menu.style.top = `${r.bottom + 6 + mh > window.innerHeight ? Math.max(8, r.top - 6 - mh) : r.bottom + 6}px`;
    anchor.setAttribute('aria-expanded', 'true');
    menu.querySelector('button').focus();
    const onOutside = (e) => { if (!menu.contains(e.target) && e.target !== anchor) closeSwatchMenu(false); };
    const onKey = (e) => {
      const items = [...menu.querySelectorAll('button')];
      const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSwatchMenu(true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
      } else if (e.key === 'Tab') closeSwatchMenu(false);
    };
    setTimeout(() => document.addEventListener('pointerdown', onOutside, true), 0);
    document.addEventListener('keydown', onKey, true);
    menuCleanup = (focusAnchor) => {
      menu.hidden = true;
      anchor.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
      if (focusAnchor) anchor.focus();
    };
  }

  // ---- setup wizard ----
  const wizard = {
    root: $('#setupWizard'),
    title: $('#setupTitle'),
    count: $('#setupStepCount'),
    summary: $('#setupSummary'),
    body: $('#setupBody'),
    back: $('#setupBack'),
    next: $('#setupNext'),
    skip: $('#setupSkip'),
  };
  const STEPS = [
    {
      title: 'Where your work is kept',
      summary: 'ahoy checked how it is running. Here is where your work is stored and what that means.',
      node: '#storageBody',
    },
    {
      title: 'Your server',
      summary: "Name your server. It's used in your announcements collection title.",
      node: '#brandGroupIdentity',
    },
    {
      title: 'Logo and colors',
      summary: 'Add your logo or mascot. ahoy picks colors from it for your bumps and posters; change any of them.',
      node: '#brandGroupLook',
    },
    {
      title: 'Font and sign-off',
      summary: 'Pick the font new bumps start with, and how you sign off your announcements.',
      node: '#brandGroupType',
    },
  ];
  let step = 0;
  let moved = null;

  function restoreMoved() {
    if (!moved) return;
    moved.marker.replaceWith(moved.node);
    moved = null;
  }

  function showStep(i) {
    restoreMoved();
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    const s = STEPS[step];
    const node = $(s.node);
    const marker = document.createComment('setup-wizard');
    node.replaceWith(marker);
    wizard.body.replaceChildren(node);
    moved = { node, marker };
    wizard.count.textContent = `Step ${step + 1} of ${STEPS.length}`;
    wizard.title.textContent = s.title;
    wizard.summary.textContent = s.summary;
    wizard.back.hidden = step === 0;
    const last = step === STEPS.length - 1;
    wizard.next.textContent = last ? 'Finish' : 'Next';
    setHelp(wizard.next, last
      ? 'Finish setup. Everything is saved; change it any time in Settings.'
      : 'Go to the next step. Changes are already saved.');
    if (s.node === '#storageBody') deps.renderOutputSettings?.();
    // The storage step is read-first; focusing its folder field would pop that field's help tip on open.
    const first = s.node === '#storageBody' ? null : node.querySelector('input:not([type=hidden]):not([disabled]), select, button:not([disabled])');
    (first || wizard.title).focus({ preventScroll: true });
  }

  async function closeWizard({ finished }) {
    await flush();
    restoreMoved();
    wizard.root.hidden = true;
    document.removeEventListener('keydown', onWizardKey);
    try {
      const r = await storage.saveAppSettings({ setupDone: true });
      setupDone = r.setupDone;
    } catch {}
    if (finished) {
      deps.onSetupFinished?.(getBrand());
    } else {
      toast('Setup skipped. Reopen it any time from Settings → Run setup.');
    }
  }

  function onWizardKey(e) {
    if (e.key !== 'Escape' || wizard.root.hidden) return;
    if (!document.querySelector('#assetPicker')?.hidden || !els.choiceMenu.hidden || !document.querySelector('#sourceMenu')?.hidden) return;
    e.preventDefault();
    closeWizard({ finished: false });
  }

  function openWizard() {
    renderAll();
    wizard.root.hidden = false;
    document.addEventListener('keydown', onWizardKey);
    showStep(0);
  }

  wizard.next.addEventListener('click', () => {
    if (step < STEPS.length - 1) showStep(step + 1);
    else closeWizard({ finished: true });
  });
  wizard.back.addEventListener('click', () => showStep(step - 1));
  wizard.skip.addEventListener('click', () => closeWizard({ finished: false }));
  els.btnRunSetup.addEventListener('click', openWizard);

  function getBrand() {
    if (!saved) return null;
    return { ...brand, colors: { ...brand.colors }, logoUrl: logoMissing ? null : logoUrl };
  }

  return {
    async load() {
      try {
        const r = await storage.getAppSettings();
        saved = r.brand;
        setupDone = r.setupDone;
      } catch (err) {
        setStatus(`Could not load your brand: ${err?.message || err}`, { error: true });
      }
      brand = normalizeBrand(saved);
      await resolveLogo();
      renderAll();
    },
    render: renderAll,
    getBrand,
    refreshFontSelect,
    needsFirstRun: () => !setupDone && !saved,
    openWizard,
    isWizardOpen: () => !wizard.root.hidden,
    onFontDeleted(stack) {
      if (brand.fontFamily !== stack) return;
      brand.fontFamily = '';
      refreshFontSelect();
      if (saved) persist();
    },
    onAssetDeleted(id) {
      if (brand.logo?.assetId !== id) return;
      logoUrl = null;
      logoMissing = true;
      renderLogo();
    },
    usesAsset: (id) => brand.logo?.assetId === id,
  };
}
