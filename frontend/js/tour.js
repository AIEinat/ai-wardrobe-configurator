// First-visit tour of the editor: four steps, each spotlighting one area with a short note.
// No library. Keyboard: Tab moves between the buttons (focus stays in the bubble), Enter
// activates, Escape closes. Whether it was seen is kept in localStorage on this device only.

export const TOUR_KEY = 'editor-tour';
const GAP = 12;
const EDGE = 8;
const PAD = 6;
const SHEET_MAX = 640;

export const STEPS = [
  { id: 'dimensions', title: 'Dimensions', tab: 'structure', targets: ['dimensions'],
    text: 'Enter the width, height and depth in millimetres, or drag the sliders.' },
  { id: 'interior', title: 'Interior', tab: 'structure', targets: ['bays'],
    text: 'The wardrobe is split into bays, and each bay holds its own shelves, rails and drawers.' },
  { id: 'front', title: 'Front', tab: 'structure', targets: ['door-type', 'door-count'],
    text: 'Choose hinged or sliding doors and see how many doors the front has.' },
  { id: 'send', title: 'Send', targets: ['send'],
    text: 'When the design is ready, request a quotation. The workshop reviews every request.' },
];

// 'done' (finished) and 'hidden' (don't show again) keep it closed. Skip stores nothing.
export const shouldAutoStart = (stored) => stored !== 'done' && stored !== 'hidden';

export const stepLabel = (index, total) => `${index + 1} of ${total}`;

export const useSheet = (viewportWidth) => viewportWidth < SHEET_MAX;

const clampTo = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

// Below, above, then beside the target; always kept inside the viewport.
export function placeBubble(target, bubble, view) {
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const centredLeft = clampTo(target.left + target.width / 2 - bubble.width / 2, EDGE, view.width - bubble.width - EDGE);
  const besideTop = clampTo(target.top, EDGE, view.height - bubble.height - EDGE);
  if (bottom + GAP + bubble.height <= view.height - EDGE) return { side: 'below', top: bottom + GAP, left: centredLeft };
  if (target.top - GAP - bubble.height >= EDGE) return { side: 'above', top: target.top - GAP - bubble.height, left: centredLeft };
  if (target.left - GAP - bubble.width >= EDGE) return { side: 'left', top: besideTop, left: target.left - GAP - bubble.width };
  if (right + GAP + bubble.width <= view.width - EDGE) return { side: 'right', top: besideTop, left: right + GAP };
  return { side: 'over', top: clampTo(view.height - bubble.height - EDGE, EDGE, view.height), left: centredLeft };
}

// The dimmed layer: the whole screen minus one padded hole per target (fill-rule evenodd).
export function spotlightPath(rects, view, pad = PAD) {
  const holes = rects.map((r) => {
    const l = Math.round(r.left - pad);
    const t = Math.round(r.top - pad);
    return `M${l} ${t}h${Math.round(r.width + pad * 2)}v${Math.round(r.height + pad * 2)}h${-Math.round(r.width + pad * 2)}Z`;
  });
  return `M0 0H${view.width}V${view.height}H0Z${holes.join('')}`;
}

function readStored() {
  try { return localStorage.getItem(TOUR_KEY); } catch { return null; }
}

function store(value) {
  try { localStorage.setItem(TOUR_KEY, value); } catch { /* private mode: the tour may show again */ }
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  || document.documentElement.classList.contains('a11y-motion');

function buildRoot() {
  const root = document.createElement('div');
  root.className = 'tour-root';
  root.innerHTML = `
    <svg class="tour-shade" aria-hidden="true"><path fill-rule="evenodd"></path></svg>
    <div class="tour-bubble" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
      <p class="tour-count" id="tour-count"></p>
      <h2 class="tour-title" id="tour-title"></h2>
      <p class="tour-text" id="tour-text"></p>
      <div class="tour-actions">
        <button type="button" class="tour-btn tour-primary" data-act="next"></button>
        <button type="button" class="tour-btn" data-act="back">Back</button>
        <button type="button" class="tour-btn tour-link" data-act="skip">Skip</button>
        <button type="button" class="tour-btn tour-link" data-act="hide">Don't show again</button>
      </div>
    </div>
    <p class="tour-sr" aria-live="polite"></p>`;
  return root;
}

function activeTab() {
  const structure = document.getElementById('tab-structure-content');
  if (structure && !structure.classList.contains('hidden')) return 'structure';
  const materials = document.getElementById('tab-materials-content');
  if (materials && !materials.classList.contains('hidden')) return 'materials';
  return 'copilot';
}

function openTab(tab) {
  if (tab && activeTab() !== tab) document.getElementById(`tab-${tab}-btn`)?.click();
}

// The part of an element that is actually on screen: clipped by every scrolling ancestor.
function visibleRect(el) {
  let { left, top, right, bottom } = el.getBoundingClientRect();
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflowY === 'visible') continue;
    const r = p.getBoundingClientRect();
    left = Math.max(left, r.left); top = Math.max(top, r.top);
    right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom);
  }
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

const targetsOf = (step) => step.targets
  .map((name) => document.querySelector(`[data-tour="${name}"]`))
  .filter((el) => el && el.getClientRects().length > 0);

function createTour() {
  let root = null;
  let index = 0;
  let returnFocus = null;
  let startTab = null;
  let frame = 0;

  const $ = (sel) => root.querySelector(sel);

  function layout() {
    frame = 0;
    if (!root) return;
    const view = { width: window.innerWidth, height: window.innerHeight };
    const rects = targetsOf(STEPS[index]).map(visibleRect).filter((r) => r.width > 0 && r.height > 0);
    const svg = $('.tour-shade');
    svg.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
    $('.tour-shade path').setAttribute('d', spotlightPath(rects, view));
    const bubble = $('.tour-bubble');
    const sheet = useSheet(view.width);
    bubble.classList.toggle('tour-sheet', sheet);
    if (sheet || rects.length === 0) {
      bubble.style.top = '';
      bubble.style.left = '';
      return;
    }
    const pos = placeBubble(rects[0], { width: bubble.offsetWidth, height: bubble.offsetHeight }, view);
    bubble.style.top = `${pos.top}px`;
    bubble.style.left = `${pos.left}px`;
  }

  const schedule = () => { if (!frame) frame = requestAnimationFrame(layout); };

  // On a phone the side panel is its own scroll area: 'start' scrolls it and the window, and the
  // extra bottom room (tour-sheet-open) lets the target rise above the sheet.
  function bringIntoView(el) {
    // Phone configurator: open the editing sheet fully first, so the target is not hidden in it.
    if (el.closest('#cfg-inspector')) {
      import('./mobile/sheet.js').then(({ ensureSheetOpen }) => {
        if (!ensureSheetOpen('full')) return; // desktop and landscape: no sheet, nothing changes
        setTimeout(() => { el.scrollIntoView({ block: 'start' }); schedule(); }, 300);
      });
    }
    const sheet = useSheet(window.innerWidth);
    document.documentElement.classList.toggle('tour-sheet-open', sheet);
    el.scrollIntoView({ block: sheet ? 'start' : 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  function show(i) {
    index = i;
    const step = STEPS[i];
    const last = i === STEPS.length - 1;
    openTab(step.tab);
    const label = stepLabel(i, STEPS.length);
    $('.tour-count').textContent = label;
    $('.tour-title').textContent = step.title;
    $('.tour-text').textContent = step.text;
    $('[data-act="next"]').textContent = last ? 'Done' : 'Next';
    $('[data-act="back"]').hidden = i === 0;
    $('.tour-sr').textContent = `Step ${label}: ${step.title}. ${step.text}`;
    const [first] = targetsOf(step);
    if (first) bringIntoView(first);
    layout();
    $('[data-act="next"]').focus();
  }

  function close(result) {
    if (!root) return;
    if (result) store(result);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('scroll', schedule, true);
    document.removeEventListener('keydown', onKey, true);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    root.remove();
    document.documentElement.classList.remove('tour-sheet-open');
    root = null;
    openTab(startTab);
    if (returnFocus && returnFocus.isConnected && returnFocus !== document.body) returnFocus.focus();
    returnFocus = null;
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(null);
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = [...root.querySelectorAll('.tour-bubble button:not([hidden])')];
    const at = buttons.indexOf(document.activeElement);
    const nextAt = event.shiftKey ? (at <= 0 ? buttons.length - 1 : at - 1) : (at === buttons.length - 1 ? 0 : at + 1);
    event.preventDefault();
    buttons[nextAt].focus();
  }

  function onClick(event) {
    const act = event.target.closest('button[data-act]')?.dataset.act;
    if (act === 'next') {
      if (index === STEPS.length - 1) close('done');
      else show(index + 1);
    } else if (act === 'back') show(Math.max(0, index - 1));
    else if (act === 'skip') close(null);
    else if (act === 'hide') close('hidden');
  }

  function start() {
    if (root) return;
    returnFocus = document.activeElement;
    startTab = activeTab();
    root = buildRoot();
    root.addEventListener('click', onClick);
    document.body.append(root);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    document.addEventListener('keydown', onKey, true);
    show(0);
  }

  return { start };
}

function init() {
  const tour = createTour();
  document.getElementById('tour-help')?.addEventListener('click', tour.start);
  if (shouldAutoStart(readStored())) requestAnimationFrame(tour.start);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
