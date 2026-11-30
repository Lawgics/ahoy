// App-wide control help. Put the text in data-help on a control (or call setHelp):
// it shows on mouse hover, keyboard focus, or a touch press-and-hold, and is exposed
// to screen readers as the control's description.

const SHOW_DELAY_MS = 350;
const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 10;

let tip = null;
let current = null;
let showTimer = null;
let press = null;
let suppressClickOn = null;

export function setHelp(el, text) {
  if (!el) return;
  if (text) {
    el.dataset.help = text;
    el.setAttribute('aria-description', text);
  } else {
    delete el.dataset.help;
    el.removeAttribute('aria-description');
  }
  if (current === el && tip && !tip.hidden) tip.textContent = text || '';
}

function describeAll(root) {
  if (root.nodeType !== 1) return;
  const nodes = root.matches?.('[data-help]') ? [root] : [];
  nodes.push(...root.querySelectorAll('[data-help]'));
  for (const n of nodes) {
    if (n.getAttribute('aria-description') !== n.dataset.help) n.setAttribute('aria-description', n.dataset.help);
  }
}

// A switch or checkbox is often visually replaced by its label; let the label stand in.
function helpTarget(node) {
  if (!(node instanceof Element)) return null;
  const direct = node.closest('[data-help]');
  if (direct) return direct;
  const label = node.closest('label');
  return label?.querySelector('[data-help]') || null;
}

function place(el) {
  const r = el.getBoundingClientRect();
  tip.style.left = '0px';
  tip.style.top = '0px';
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  const margin = 8;
  let left = r.left + r.width / 2 - tw / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - tw - margin));
  let top = r.bottom + 8;
  let below = true;
  if (top + th > window.innerHeight - margin) {
    top = r.top - th - 8;
    below = false;
  }
  if (top < margin) top = margin;
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  tip.classList.toggle('helpTip-above', !below);
}

export function showHelp(el) {
  const text = el?.dataset?.help;
  if (!text || !el.isConnected) return;
  clearTimeout(showTimer);
  current = el;
  tip.textContent = text;
  tip.hidden = false;
  place(el);
  tip.classList.add('helpTip-show');
}

export function hideHelp() {
  clearTimeout(showTimer);
  if (!tip || tip.hidden) return;
  tip.classList.remove('helpTip-show');
  tip.hidden = true;
  current = null;
}

function scheduleShow(el) {
  clearTimeout(showTimer);
  showTimer = setTimeout(() => showHelp(el), SHOW_DELAY_MS);
}

function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press = null;
}

export function initHelp() {
  if (tip) return;
  tip = document.createElement('div');
  tip.id = 'helpTip';
  tip.className = 'helpTip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);

  describeAll(document.body);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') describeAll(r.target);
      else for (const n of r.addedNodes) describeAll(n);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-help'] });

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = helpTarget(e.target);
    if (!el) return;
    if (el === current) return;
    scheduleShow(el);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const el = helpTarget(e.target);
    if (!el) return;
    if (el.contains(e.relatedTarget)) return;
    clearTimeout(showTimer);
    if (current === el) hideHelp();
  });

  document.addEventListener('focusin', (e) => {
    const el = helpTarget(e.target);
    if (!el) { hideHelp(); return; }
    let keyboard = true;
    try { keyboard = e.target.matches(':focus-visible'); } catch {}
    if (keyboard) showHelp(el);
  });
  document.addEventListener('focusout', () => {
    if (!press) hideHelp();
  });

  document.addEventListener('pointerdown', (e) => {
    suppressClickOn = null;
    if (e.pointerType !== 'touch') {
      if (current && !current.contains(e.target)) hideHelp();
      return;
    }
    hideHelp();
    const el = helpTarget(e.target);
    cancelPress();
    if (!el) return;
    press = {
      el,
      x: e.clientX,
      y: e.clientY,
      timer: setTimeout(() => {
        showHelp(el);
        suppressClickOn = el;
        press = null;
      }, LONG_PRESS_MS),
    };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!press || e.pointerType !== 'touch') return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_TOLERANCE_PX) cancelPress();
  }, true);
  document.addEventListener('pointerup', cancelPress, true);
  document.addEventListener('pointercancel', cancelPress, true);
  // The release after a long press shouldn't also activate the control.
  document.addEventListener('click', (e) => {
    if (!suppressClickOn) return;
    const el = suppressClickOn;
    suppressClickOn = null;
    if (el.contains(e.target)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (current && current.contains(e.target)) e.preventDefault();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && current) hideHelp();
  });
  window.addEventListener('scroll', hideHelp, true);
  window.addEventListener('resize', hideHelp);
}
