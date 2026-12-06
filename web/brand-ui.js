import * as storage from './storage.js';
import { toast } from './library-ui.js';
import { setHelp } from './help.js';
import {
  emptyBrand, normalizeBrand, resolveCollectionTitle, extractPalette, rolesFromPalette, loadImage,
  DEFAULT_COLLECTION_TITLE,
} from './brand.js';

const $ = (sel) => document.querySelector(sel);
const SAVE_DELAY_MS = 500;

// deps: { chooseMedia, fillFontSelect, defaultFontStack, addFontsFromChoice, onBrandChanged, renderOutputSettings, storageStepBlocked }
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
    mock: $('#plexMock'),
    mockCollection: $('#plexMockCollection'),
    mockHome: $('#brandMockSlot'),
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
    renderMock();
  }

  const MOCK_TITLES = ['Server maintenance', 'Movie night', 'Welcome aboard'];

  // Illustration only: the announcements collection on a viewer's Plex Home, in the brand's look.
  function renderMock() {
    if (!els.mock) return;
    els.mockCollection.textContent = resolveCollectionTitle(els.collectionTitle.value, els.serverName.value || 'The Pirate Ship');
    const font = brand.fontFamily || deps.defaultFontStack;
    const sign = brand.signOffName || 'Captain Petra';
    for (const [i, poster] of els.mock.querySelectorAll('.plexMockPoster-brand').entries()) {
      poster.style.background = brand.colors.background;
      poster.style.color = brand.colors.text;
      poster.style.fontFamily = font;
      poster.style.borderBottomColor = brand.colors.accent;
      const art = poster.querySelector('.plexMockArt');
      const img = document.createElement('img');
      img.src = brand.logo && logoUrl ? logoUrl : './assets/example-pirate-dog.png';
      img.alt = '';
      art.replaceChildren(img);
      poster.querySelector('.plexMockPosterTitle').textContent = MOCK_TITLES[i % MOCK_TITLES.length];
      poster.querySelector('.plexMockPosterSign').textContent = sign;
    }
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
    renderMock();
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
    renderMock();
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
      if (f === 'signOffName') renderMock();
      scheduleSave();
    });
  }

  for (const [role, key] of Object.entries(colorFields)) {
    els[key].addEventListener('input', () => {
      brand.colors[role] = els[key].value;
      brand.colorsCustom = true;
      els.btnColorsReset.disabled = !brand.palette.length;
      renderMock();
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
    renderMock();
    scheduleSave();
  });

  els.btnAddFont.addEventListener('click', async () => {
    const font = await deps.addFontsFromChoice(els.btnAddFont);
    if (!font) return;
    brand.fontFamily = font.stack;
    refreshFontSelect();
    renderMock();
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
    logo: $('#setupLogo'),
    mockSlot: $('#setupMockSlot'),
  };
  // Welcome carries its intro in its own body. The storage step reuses the Storage Mode section's
  // summary (with its link); the rest brand the Plex server viewers watch, so they show the Plex
  // Home illustration.
  const STEPS = [
    { title: 'Welcome to Ahoy!', node: '#setupWelcome', logo: true },
    { title: 'Storage Mode', summaryFrom: '#storageSummary', node: '#storageBody' },
    {
      title: 'Your Plex server',
      summary: "This brands the Plex server your viewers watch, not the Ahoy server. Name it; the name goes in the title of the announcements collection they see on Plex Home.",
      node: '#brandGroupIdentity',
      mock: true,
    },
    {
      title: 'Logo and colors',
      summary: 'Add your Plex server\'s logo or mascot. Ahoy picks colors from it for the bumps and posters your viewers see; change any of them.',
      node: '#brandGroupLook',
      mock: true,
    },
    {
      title: 'Font and sign-off',
      summary: 'Pick the font your announcements start with, and the name your viewers see at the end of them.',
      node: '#brandGroupType',
      mock: true,
    },
  ];
  let step = 0;
  let moved = null;

  // One illustration: it lives at the top of Settings → Brand and is borrowed by the wizard's
  // brand steps.
  function placeMock(inWizard) {
    if (!els.mock) return;
    const home = inWizard ? wizard.mockSlot : els.mockHome;
    if (home && els.mock.parentElement !== home) home.append(els.mock);
  }

  function restoreMoved() {
    placeMock(false);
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
    if (s.summaryFrom) wizard.summary.replaceChildren(...[...$(s.summaryFrom).childNodes].map((n) => n.cloneNode(true)));
    else wizard.summary.textContent = s.summary || '';
    wizard.summary.hidden = !wizard.summary.textContent;
    wizard.root.querySelector('[role=dialog]').setAttribute('aria-describedby', s.summary || s.summaryFrom ? 'setupSummary' : 'welcomeIntro');
    if (wizard.logo) wizard.logo.hidden = !s.logo;
    placeMock(!!s.mock);
    renderMock();
    wizard.back.hidden = step === 0;
    const last = step === STEPS.length - 1;
    wizard.next.textContent = last ? 'Finish' : 'Next';
    refreshStepGate();
    if (s.node === '#storageBody') deps.renderOutputSettings?.();
    // The welcome and storage steps are read-first; focusing their first control would pop its help tip on open.
    const first = s.node === '#storageBody' || s.node === '#setupWelcome' ? null : node.querySelector('input:not([type=hidden]):not([disabled]), select, button:not([disabled])');
    (first || wizard.title).focus({ preventScroll: true });
  }

  function stepBlocked() {
    return !wizard.root.hidden && STEPS[step].node === '#storageBody' && !!deps.storageStepBlocked?.();
  }

  // Ahoy server mode can't move on without a saved output folder. Next stays focusable (so its
  // tooltip still explains why) but does nothing.
  function refreshStepGate() {
    const blocked = stepBlocked();
    const last = step === STEPS.length - 1;
    wizard.next.setAttribute('aria-disabled', blocked ? 'true' : 'false');
    wizard.next.classList.toggle('btn-blocked', blocked);
    setHelp(wizard.next, blocked
      ? 'Save an output folder first, or choose Browser only if you don\'t want to set up the server.'
      : last
        ? 'Finish setup. Everything is saved; change it any time in Settings.'
        : 'Go to the next step. Changes are already saved.');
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
      deps.onSetupFinished?.(getBrand(), brandAtOpen);
    } else {
      toast('Setup skipped. Reopen it any time from Settings → Run setup.');
    }
  }

  function onWizardKey(e) {
    if (e.key !== 'Escape' || wizard.root.hidden) return;
    if (!document.querySelector('#assetPicker')?.hidden || !els.choiceMenu.hidden || !document.querySelector('#sourceMenu')?.hidden) return;
    if (!document.querySelector('#confirmDialog')?.hidden) return;
    e.preventDefault();
    closeWizard({ finished: false });
  }

  let brandAtOpen = null;

  function openWizard({ atStorage = false } = {}) {
    brandAtOpen = getBrand();
    renderAll();
    wizard.root.hidden = false;
    document.addEventListener('keydown', onWizardKey);
    showStep(atStorage ? STEPS.findIndex((x) => x.node === '#storageBody') : 0);
  }

  wizard.next.addEventListener('click', () => {
    if (stepBlocked()) {
      refreshStepGate();
      document.querySelector('#settingsOutputFolder')?.focus();
      return;
    }
    if (step < STEPS.length - 1) showStep(step + 1);
    else closeWizard({ finished: true });
  });
  wizard.back.addEventListener('click', () => showStep(step - 1));
  wizard.skip.addEventListener('click', () => closeWizard({ finished: false }));
  els.btnRunSetup.addEventListener('click', () => openWizard());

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
    flush,
    refreshStepGate,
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
