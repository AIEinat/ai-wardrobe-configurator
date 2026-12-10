// Bottom sheet for the configurator's inspector on a phone in portrait. Three snap points: peek (just
// the handle and title), half, full. Drag the handle, or tap it to step peek → half → full → peek,
// which is the non-drag path the PRD asks for. The sheet height is published as
// --mobile-bottom-offset so the assistant button can ride above it.

export const SNAPS = ['peek', 'half', 'full'];
const PEEK_PX = 88;
const FULL_GAP_PX = 24;
const FLICK_PX_PER_MS = 0.5;
const TAP_SLOP_PX = 6;

export const sheetHeights = (areaHeight) => ({
  peek: PEEK_PX,
  half: Math.round(areaHeight * 0.5),
  full: areaHeight - FULL_GAP_PX,
});

export function snapSheet({ height, velocity, heights }) {
  const ordered = SNAPS.map((name) => [name, heights[name]]);
  if (velocity > FLICK_PX_PER_MS) return (ordered.find(([, h]) => h > height) ?? ordered[ordered.length - 1])[0];
  if (velocity < -FLICK_PX_PER_MS) return ([...ordered].reverse().find(([, h]) => h < height) ?? ordered[0])[0];
  return ordered.reduce((best, cur) => (Math.abs(cur[1] - height) < Math.abs(best[1] - height) ? cur : best))[0];
}

export const nextSnap = (snap) => SNAPS[(SNAPS.indexOf(snap) + 1) % SNAPS.length];

// What the floating buttons ride on: the sheet height, but never above the half snap, so at full
// height they stay clear of the header and the step bar.
export const publishedOffset = (height, heights) => Math.min(height, heights.half);

let active = null;
let lastSnap = 'peek'; // survives a rotation to landscape and back

// Returns true when a sheet is mounted (phone portrait), so callers know the panel moved.
export function ensureSheetOpen(min = 'half') {
  if (!active) return false;
  if (SNAPS.indexOf(active.getSnap()) < SNAPS.indexOf(min)) active.setSnap(min);
  return true;
}

export function mountSheet(inspector, { onResize = () => {} } = {}) {
  const root = document.documentElement;
  let snap = 'peek';
  let heights = sheetHeights(inspector.parentElement.getBoundingClientRect().height);

  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'm-sheet-handle';
  handle.setAttribute('aria-label', 'Configuration panel');
  handle.setAttribute('aria-controls', inspector.id);
  inspector.prepend(handle);
  inspector.classList.add('m-sheet');

  function apply(px, animate = true) {
    inspector.classList.toggle('m-sheet--dragging', !animate);
    inspector.style.height = `${px}px`;
    root.style.setProperty('--mobile-bottom-offset', `${publishedOffset(px, heights)}px`);
    onResize(px);
  }
  function setSnap(name) {
    snap = name;
    handle.setAttribute('aria-expanded', String(name !== 'peek'));
    inspector.dataset.snap = name;
    if (name === 'peek') inspector.scrollTop = 0;
    apply(heights[name]);
  }

  // ---------- drag ----------
  let drag = null;
  function onDown(event) {
    if (!event.isPrimary) return;
    suppressClick = false; // a touch drag may have cancelled the click that would have cleared it
    drag = { startY: event.clientY, startH: inspector.getBoundingClientRect().height, moved: false, trail: [] };
    handle.setPointerCapture(event.pointerId);
  }
  function onMove(event) {
    if (!drag) return;
    const dy = drag.startY - event.clientY; // up = taller
    if (Math.abs(dy) > TAP_SLOP_PX) drag.moved = true;
    if (!drag.moved) return;
    const h = Math.min(Math.max(drag.startH + dy, heights.peek), heights.full);
    drag.trail.push({ t: event.timeStamp, h });
    drag.trail = drag.trail.filter((p) => event.timeStamp - p.t <= 100);
    apply(h, false);
  }
  function onUp(event) {
    if (!drag) return;
    const { moved, trail } = drag;
    drag = null;
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    if (!moved) return; // the click handler steps to the next snap
    const first = trail[0];
    const last = trail[trail.length - 1];
    const velocity = first && last && last.t > first.t ? (last.h - first.h) / (last.t - first.t) : 0;
    const height = last ? last.h : heights[snap];
    setSnap(snapSheet({ height, velocity, heights }));
    suppressClick = true;
  }
  let suppressClick = false;
  function onClick() {
    if (suppressClick) { suppressClick = false; return; }
    setSnap(nextSnap(snap));
  }

  // ---------- viewport changes ----------
  function onViewport() {
    const focused = document.activeElement;
    if (focused && focused !== handle && inspector.contains(focused) && /^(INPUT|SELECT|TEXTAREA)$/.test(focused.tagName)) {
      focused.scrollIntoView({ block: 'center' }); // keyboard opened: keep the field visible, keep the height
      return;
    }
    heights = sheetHeights(inspector.parentElement.getBoundingClientRect().height);
    apply(heights[snap]);
  }

  handle.addEventListener('pointerdown', onDown);
  handle.addEventListener('pointermove', onMove);
  handle.addEventListener('pointerup', onUp);
  handle.addEventListener('pointercancel', onUp);
  handle.addEventListener('click', onClick);
  window.addEventListener('resize', onViewport);
  window.visualViewport?.addEventListener('resize', onViewport);

  setSnap(lastSnap);

  const api = {
    setSnap,
    getSnap: () => snap,
    destroy() {
      lastSnap = snap;
      window.removeEventListener('resize', onViewport);
      window.visualViewport?.removeEventListener('resize', onViewport);
      handle.remove();
      inspector.classList.remove('m-sheet', 'm-sheet--dragging');
      inspector.style.height = '';
      delete inspector.dataset.snap;
      root.style.removeProperty('--mobile-bottom-offset');
      if (active === api) active = null;
    },
  };
  active = api;
  return api;
}
