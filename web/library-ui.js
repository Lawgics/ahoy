import * as storage from './storage.js';

const $ = (sel) => document.querySelector(sel);

const KIND_LABEL = { image: 'Image', video: 'Video', audio: 'Audio', font: 'Font' };
const KIND_ACCEPT = {
  image: 'image/*,.svg',
  video: 'video/*,.mkv,.mov',
  audio: 'audio/*,.m4a,.flac,.opus',
  font: '.ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2',
};
const AUDIO_ICON = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M9 18.5a2.5 2.5 0 1 1-2-2.45V5.6l11-2.2v12.1a2.5 2.5 0 1 1-2-2.45V7.1L9 8.5z"/></svg>';

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function acceptForKinds(kinds) {
  return kinds.map((k) => KIND_ACCEPT[k]).filter(Boolean).join(',');
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) if (c) node.append(c);
  return node;
}

let toastTimer = null;
export function toast(message, { error = false, ms = 4200, action = null } = {}) {
  let node = $('#appToast');
  if (!node) {
    node = el('div', { id: 'appToast', class: 'appToast', role: 'status', 'aria-live': 'polite' });
    document.body.append(node);
  }
  node.replaceChildren(el('span', { class: 'appToastText', text: message }));
  if (action) {
    node.append(el('button', {
      type: 'button',
      class: 'btn small appToastAction',
      text: action.label,
      'data-help': action.help || `${action.label}. The message closes.`,
      onclick: () => {
        node.classList.remove('appToast-show');
        action.onClick();
      },
    }));
  }
  node.classList.toggle('appToast-hasAction', !!action);
  node.classList.toggle('appToast-error', error);
  node.classList.add('appToast-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('appToast-show'), ms);
}

export function describeUploadErrors(errors) {
  return errors.map((e) => `${e.name}: ${e.error}`).join('; ');
}

// Opens the OS file chooser; resolves with the chosen files (possibly empty).
export function pickFiles({ accept = '', multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'file', accept, multiple, hidden: true });
    let settled = false;
    const done = (files) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => done([...(input.files || [])]));
    // Some browsers fire "cancel" just before "change"; let a late change win.
    input.addEventListener('cancel', () => setTimeout(() => done([]), 400));
    // input.click() bubbles; keep it from reaching click-outside handlers (e.g. card collapse).
    input.addEventListener('click', (e) => e.stopPropagation());
    document.body.append(input);
    input.click();
  });
}

export function initLibraryUi(deps) {
  const {
    showConfirm,
    showPrompt,
    fontStackForAsset,
    describeAssetUse,
    onAssetsAdded,
    onAssetRenamed,
    onAssetDeleted,
    loadTemplate,
    exportTemplate,
    importTemplate,
    browserTemplatesToMigrate,
    migrateBrowserTemplates,
    onTemplatesChanged,
  } = deps;

  const grid = $('#libGrid');
  const emptyEl = $('#libEmpty');
  const drop = $('#libDrop');
  const hintEl = $('#libStorageHint');
  const chips = [...document.querySelectorAll('.libChip')];
  const uploadInput = $('#libUploadFile');
  const templatesList = $('#libTemplates');
  const templatesEmpty = $('#libTemplatesEmpty');
  const exportsList = $('#libExports');
  const exportsEmpty = $('#libExportsEmpty');
  const migrateBox = $('#libTemplateMigrate');
  const migrateText = $('#libTemplateMigrateText');

  let filter = '';
  let visible = false;

  function thumbFor(asset) {
    const box = el('div', { class: `libThumb libThumb-${asset.kind}` });
    if (asset.kind === 'image') {
      box.append(el('img', { src: asset.url, alt: '', loading: 'lazy', decoding: 'async' }));
    } else if (asset.kind === 'video') {
      const v = el('video', { muted: true, preload: 'metadata', playsinline: true, src: `${asset.url}#t=0.5` });
      v.muted = true;
      box.append(v);
    } else if (asset.kind === 'audio') {
      box.innerHTML = AUDIO_ICON;
    } else if (asset.kind === 'font') {
      const sample = el('span', { class: 'libFontSample', text: 'Aa' });
      sample.style.fontFamily = fontStackForAsset(asset.id);
      box.append(sample);
    }
    return box;
  }

  function assetMeta(asset) {
    return [KIND_LABEL[asset.kind], String(asset.ext || '').toUpperCase(), formatBytes(asset.size)]
      .filter(Boolean).join(' · ');
  }

  async function renameAssetFlow(asset) {
    const name = await showPrompt('Rename this file in the Library.', {
      title: 'Rename', label: 'Name', defaultValue: asset.name, confirmLabel: 'Rename',
    });
    if (!name || name === asset.name) return;
    try {
      const updated = await storage.renameAsset(asset.id, name);
      onAssetRenamed?.(updated);
      await renderMedia();
    } catch (err) {
      toast(`Could not rename: ${err.message}`, { error: true });
    }
  }

  async function deleteAssetFlow(asset) {
    const use = describeAssetUse?.(asset) || '';
    const ok = await showConfirm(
      `Delete "${asset.name}" from the Library?${use ? `\n\n${use}` : ''}\n\nThis cannot be undone.`,
      { title: 'Delete file?', confirmLabel: 'Delete' },
    );
    if (!ok) return;
    try {
      await storage.deleteAsset(asset.id);
      onAssetDeleted?.(asset);
      await renderMedia();
      toast(`Deleted ${asset.name}.`);
    } catch (err) {
      toast(`Could not delete: ${err.message}`, { error: true });
    }
  }

  function assetTile(asset, { onPick } = {}) {
    const tile = el('div', { class: 'libTile', 'data-id': asset.id, 'data-kind': asset.kind });
    const name = el('div', { class: 'libTileName', text: asset.name, title: asset.name });
    const meta = el('div', { class: 'libTileMeta', text: assetMeta(asset) });
    if (asset.builtIn) tile.classList.add('libTile-builtIn');
    if (onPick) {
      const btn = el('button', {
        type: 'button', class: 'libTilePick', 'aria-label': `Use ${asset.name}`, onclick: () => onPick(asset),
        'data-help': `Use ${asset.name} here. It stays in the Library.`,
      }, [thumbFor(asset), el('div', { class: 'libTileInfo' }, [name, meta])]);
      tile.append(btn);
      return tile;
    }
    tile.append(thumbFor(asset), el('div', { class: 'libTileInfo' }, [name, meta]));
    if (asset.builtIn) {
      tile.append(el('div', { class: 'libTileActions' }, [
        el('span', {
          class: 'libBuiltInTag', tabindex: '0', text: 'Built-in',
          'data-help': `${asset.name} comes with Ahoy. Anyone can use it in bumps, templates or as a logo; it can't be renamed or deleted.`,
        }),
      ]));
      return tile;
    }
    tile.append(el('div', { class: 'libTileActions' }, [
      el('button', {
        type: 'button', class: 'btn small secondary linkish', text: 'Rename', onclick: () => renameAssetFlow(asset),
        'data-help': `Rename ${asset.name} in the Library. Bumps and templates that use it keep working.`,
      }),
      el('button', {
        type: 'button', class: 'btn small secondary linkish libDanger', text: 'Delete', onclick: () => deleteAssetFlow(asset),
        'data-help': `Delete ${asset.name} from the Library (asks first). Bumps or templates that use it will show it as missing.`,
      }),
    ]));
    return tile;
  }

  async function renderMedia() {
    let assets = [];
    try {
      assets = await storage.listAssets(filter ? [filter] : []);
    } catch (err) {
      toast(`Could not load the Library: ${err.message}`, { error: true });
    }
    grid.replaceChildren(...assets.map((a) => assetTile(a)));
    const uploaded = assets.filter((a) => !a.builtIn).length;
    emptyEl.hidden = uploaded > 0;
    if (!uploaded) {
      emptyEl.querySelector('.libEmptyTitle').textContent = filter
        ? `No ${KIND_LABEL[filter].toLowerCase()} files ${assets.length ? 'uploaded ' : ''}yet`
        : assets.length ? 'Nothing uploaded yet' : 'Nothing here yet';
    }
  }

  async function uploadFiles(files) {
    if (!files.length) return [];
    toast(`Uploading ${files.length} file${files.length === 1 ? '' : 's'}…`, { ms: 60000 });
    try {
      const { assets, errors } = await storage.uploadAssets(files);
      if (assets.length) await onAssetsAdded?.(assets);
      if (errors.length) {
        toast(`${assets.length ? `Added ${assets.length}. ` : ''}Skipped: ${describeUploadErrors(errors)}`, { error: true, ms: 8000 });
      } else {
        toast(`Added ${assets.length} file${assets.length === 1 ? '' : 's'} to the Library.`);
      }
      if (visible) await renderMedia();
      return assets;
    } catch (err) {
      toast(`Upload failed: ${err.message}`, { error: true, ms: 8000 });
      return [];
    }
  }

  function templateMeta(t) {
    const bits = [`${t.cardCount} card${t.cardCount === 1 ? '' : 's'}`];
    if (t.hasAudio) bits.push('audio');
    if (t.hasBackground) bits.push('background');
    const when = formatDate(t.savedAt);
    return `${bits.join(', ')}${when ? ` · saved ${when}` : ''}`;
  }

  async function renderTemplates() {
    let list = [];
    try {
      list = await storage.listTemplates();
    } catch (err) {
      toast(`Could not load templates: ${err.message}`, { error: true });
    }
    templatesList.replaceChildren(...list.map((t) => el('li', { class: 'libRow', 'data-id': t.id }, [
      el('div', { class: 'libRowMain' }, [
        el('div', { class: 'libRowTitle', text: t.name }),
        el('div', { class: 'libRowMeta', text: templateMeta(t) }),
      ]),
      el('div', { class: 'libRowActions' }, [
        el('button', {
          type: 'button', class: 'btn small', text: 'Load', onclick: () => loadTemplate(t.id),
          'data-help': `Load "${t.name}" into Bumps, replacing the current cards (asks first).`,
        }),
        el('button', {
          type: 'button', class: 'btn small secondary', text: 'Rename',
          'data-help': `Rename the template "${t.name}".`,
          onclick: async () => {
            const name = await showPrompt('Rename this template.', {
              title: 'Rename template', label: 'Template name', defaultValue: t.name, confirmLabel: 'Rename',
            });
            if (!name || name === t.name) return;
            try {
              await storage.renameTemplate(t.id, name);
              await onTemplatesChanged?.();
            } catch (err) {
              toast(err.status === 409 ? `A template named "${name}" already exists.` : `Could not rename: ${err.message}`, { error: true });
            }
          },
        }),
        el('button', {
          type: 'button', class: 'btn small secondary', text: 'Export', onclick: () => exportTemplate(t.id),
          'data-help': `Download "${t.name}" with its media and fonts as one .ahoy.json file, to back it up or move it to another ahoy.`,
        }),
        el('button', {
          type: 'button', class: 'btn small secondary libDanger', text: 'Delete',
          'data-help': `Delete the template "${t.name}" (asks first). Library files it uses are kept.`,
          onclick: async () => {
            const ok = await showConfirm(`Delete template "${t.name}"?\n\nLibrary files it uses are kept.`, {
              title: 'Delete template?', confirmLabel: 'Delete',
            });
            if (!ok) return;
            try {
              await storage.deleteTemplate(t.id);
              await onTemplatesChanged?.();
              toast(`Deleted template "${t.name}".`);
            } catch (err) {
              toast(`Could not delete: ${err.message}`, { error: true });
            }
          },
        }),
      ]),
    ])));
    templatesEmpty.hidden = list.length > 0;

    const pending = await browserTemplatesToMigrate();
    migrateBox.hidden = !pending;
    if (pending) {
      migrateText.textContent = `${pending} template${pending === 1 ? ' is' : 's are'} saved only in this browser. Import ${pending === 1 ? 'it' : 'them'} to the Ahoy server so ${pending === 1 ? 'it shows' : 'they show'} up everywhere.`;
    }
  }

  // Entries made before destinations were recorded: anything with an output path
  // was written to the folder; everything else was downloaded.
  function exportDestination(x) {
    if (x.outputPath) return `Saved to ${x.outputPath}`;
    if (x.outputError) return `Downloaded to your browser (output folder failed: ${x.outputError})`;
    return 'Downloaded to your browser';
  }

  async function renderExports() {
    let list = [];
    try {
      list = await storage.listExports();
    } catch (err) {
      toast(`Could not load exports: ${err.message}`, { error: true });
    }
    exportsList.replaceChildren(...list.map((x) => {
      const meta = [formatDate(x.createdAt), formatBytes(x.size)].filter(Boolean).join(' · ');
      return el('li', { class: 'libRow', 'data-id': x.id }, [
        el('div', { class: 'libRowMain' }, [
          el('div', { class: 'libRowTitle', text: x.fileName }),
          el('div', { class: 'libRowMeta', text: meta }),
          el('div', { class: 'libRowMeta libRowPath', text: exportDestination(x), title: x.outputPath || x.outputError || '' }),
        ]),
        el('div', { class: 'libRowActions' }, [
          el('button', {
            type: 'button', class: 'btn small', text: 'Download',
            'data-help': `Download a copy of ${x.fileName} to your browser.`,
            onclick: async () => {
              try {
                const { url, revoke } = await storage.exportFileUrl(x.id, { download: true });
                const a = el('a', { href: url, download: x.fileName, hidden: true });
                document.body.append(a);
                a.click();
                a.remove();
                revoke();
              } catch (err) {
                toast(`Could not download: ${err.message}`, { error: true });
              }
            },
          }),
          el('button', {
            type: 'button', class: 'btn small secondary libDanger', text: 'Delete',
            'data-help': x.outputPath
              ? `Remove ${x.fileName} from this list (asks first). The copy in your output folder isn't touched.`
              : `Remove ${x.fileName} from this list (asks first).`,
            onclick: async () => {
              const extra = x.outputPath ? '\n\nThe copy in your output folder is kept.' : '';
              const ok = await showConfirm(`Delete "${x.fileName}" from Exports?${extra}`, {
                title: 'Delete export?', confirmLabel: 'Delete',
              });
              if (!ok) return;
              try {
                await storage.deleteExport(x.id);
                await renderExports();
              } catch (err) {
                toast(`Could not delete: ${err.message}`, { error: true });
              }
            },
          }),
        ]),
      ]);
    }));
    exportsEmpty.hidden = list.length > 0;
  }

  function renderHint() {
    hintEl.textContent = storage.isServer()
      ? 'Saved on the Ahoy server.'
      : 'Saved in this browser only (no Ahoy server detected).';
  }

  async function render() {
    renderHint();
    await Promise.all([renderMedia(), renderTemplates(), renderExports()]);
  }

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      filter = chip.dataset.filter || '';
      for (const c of chips) c.classList.toggle('libChip-active', c === chip);
      renderMedia();
    });
  }

  $('#btnLibUpload')?.addEventListener('click', () => uploadInput.click());
  uploadInput?.addEventListener('change', async () => {
    const files = [...(uploadInput.files || [])];
    uploadInput.value = '';
    await uploadFiles(files);
  });

  let dragDepth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  drop.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    drop.classList.add('libDrop-active');
  });
  drop.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  drop.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) drop.classList.remove('libDrop-active');
  });
  drop.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    drop.classList.remove('libDrop-active');
    await uploadFiles([...(e.dataTransfer.files || [])]);
  });

  $('#btnLibImportTemplate')?.addEventListener('click', () => importTemplate());
  $('#btnLibMigrateTemplates')?.addEventListener('click', async () => {
    await migrateBrowserTemplates();
    await renderTemplates();
  });

  // ---- picker ----

  const picker = $('#assetPicker');
  const pickerTitle = $('#assetPickerTitle');
  const pickerGrid = $('#assetPickerGrid');
  const pickerEmpty = $('#assetPickerEmpty');
  let pickerResolve = null;

  function closePicker(result) {
    picker.hidden = true;
    document.removeEventListener('keydown', onPickerKey);
    const r = pickerResolve;
    pickerResolve = null;
    r?.(result);
  }

  function onPickerKey(e) {
    if (!picker.hidden && e.key === 'Escape') {
      e.preventDefault();
      closePicker(null);
    }
  }

  // Resolves { asset } | { files } | null.
  async function openPicker({ kinds, title = 'Choose from library' }) {
    if (pickerResolve) closePicker(null);
    pickerTitle.textContent = title;
    pickerGrid.replaceChildren();
    pickerEmpty.hidden = true;
    picker.hidden = false;
    document.addEventListener('keydown', onPickerKey);
    const result = new Promise((resolve) => { pickerResolve = resolve; });

    $('#assetPickerUpload').onclick = async () => {
      const files = await pickFiles({ accept: acceptForKinds(kinds) });
      if (files.length) closePicker({ files });
    };
    $('#assetPickerCancel').onclick = () => closePicker(null);
    picker.querySelector('[data-picker-cancel]').onclick = () => closePicker(null);

    let assets = [];
    try {
      assets = await storage.listAssets(kinds);
    } catch (err) {
      pickerEmpty.textContent = `Could not load the Library: ${err.message}`;
      pickerEmpty.hidden = false;
    }
    if (picker.hidden) return result;
    pickerGrid.replaceChildren(...assets.map((a) => assetTile(a, { onPick: (asset) => closePicker({ asset }) })));
    if (!assets.length && pickerEmpty.hidden) {
      const what = kinds.map((k) => KIND_LABEL[k].toLowerCase()).join(' or ');
      pickerEmpty.textContent = `No ${what} files in the Library yet. Upload one from your computer.`;
      pickerEmpty.hidden = false;
    }
    pickerGrid.querySelector('button')?.focus();
    return result;
  }

  // ---- source menu ----

  const menu = $('#sourceMenu');
  let menuResolve = null;
  let menuAnchor = null;

  function closeMenu(choice) {
    if (menu.hidden) return;
    menu.hidden = true;
    menuAnchor?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onMenuOutside, true);
    document.removeEventListener('keydown', onMenuKey, true);
    window.removeEventListener('resize', onMenuDismiss);
    window.removeEventListener('scroll', onMenuDismiss, true);
    const r = menuResolve;
    menuResolve = null;
    const anchor = menuAnchor;
    menuAnchor = null;
    if (choice == null) anchor?.focus();
    r?.(choice);
  }

  function onMenuOutside(e) {
    if (menu.contains(e.target) || e.target === menuAnchor) return;
    closeMenu(null);
  }

  function onMenuDismiss() {
    closeMenu(null);
  }

  function onMenuKey(e) {
    const items = [...menu.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(null);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
      next.focus();
    } else if (e.key === 'Tab') {
      closeMenu(null);
    }
  }

  function positionMenu(anchor) {
    const r = anchor.getBoundingClientRect();
    menu.style.minWidth = `${Math.max(r.width, 200)}px`;
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let left = r.left;
    if (left + mw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - 8 - mw);
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - 6 - mh);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function showMenu(anchor) {
    if (menuResolve) closeMenu(null);
    return new Promise((resolve) => {
      menuResolve = resolve;
      menuAnchor = anchor;
      anchor.setAttribute('aria-expanded', 'true');
      menu.hidden = false;
      positionMenu(anchor);
      menu.querySelector('[role="menuitem"]').focus();
      // Listen after this click finishes so it doesn't immediately close the menu.
      setTimeout(() => {
        document.addEventListener('pointerdown', onMenuOutside, true);
        window.addEventListener('resize', onMenuDismiss);
        window.addEventListener('scroll', onMenuDismiss, true);
      }, 0);
      document.addEventListener('keydown', onMenuKey, true);
    });
  }

  for (const item of menu.querySelectorAll('[role="menuitem"]')) {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenu(item.dataset.source);
    });
  }

  // Shows "Upload from computer / Choose from library" under the anchor.
  // Resolves { asset } | { files } | null.
  async function chooseMedia(anchor, { kinds, title, multiple = false }) {
    if (!menu.hidden && menuAnchor === anchor) {
      closeMenu(null);
      return null;
    }
    const choice = await showMenu(anchor);
    if (choice === 'computer') {
      const files = await pickFiles({ accept: acceptForKinds(kinds), multiple });
      return files.length ? { files } : null;
    }
    if (choice === 'library') return openPicker({ kinds, title });
    return null;
  }

  return {
    render,
    renderTemplates,
    renderExports,
    renderMedia,
    chooseMedia,
    openPicker,
    uploadFiles,
    setVisible(v) {
      visible = v;
      if (v) render();
    },
    isPickerOpen: () => !picker.hidden || !menu.hidden,
  };
}
