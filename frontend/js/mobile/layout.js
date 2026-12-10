// Phone layout decisions. Pure functions are unit-tested; currentLayout() reads the window.
// The CSS media queries in css/mobile.css mirror layoutFor():
//   phone-portrait:  (max-width: 767px) and not phone-landscape
//   phone-landscape: (max-height: 499px) and (orientation: landscape)

const PHONE_MAX_WIDTH = 768;
const LANDSCAPE_MAX_HEIGHT = 500;
const DOWNGRADE_SAMPLES = 60;
const DOWNGRADE_MEDIAN_MS = 40;

export function layoutFor({ width, height }) {
  if (height < LANDSCAPE_MAX_HEIGHT && width > height) return 'phone-landscape';
  if (width < PHONE_MAX_WIDTH) return 'phone-portrait';
  return 'desktop';
}

export const isPhone = (layout) => layout !== 'desktop';

// Some phone browsers shrink the window when the on-screen keyboard opens. While a field is being
// edited and the width has not changed, keep the layout the page already had.
export function stableLayout(prev, size, { editing }) {
  if (prev && editing && size.width === prev.width) return prev.layout;
  return layoutFor(size);
}

let lastLayout = null;
const isEditing = () => {
  const el = document.activeElement;
  return Boolean(el) && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
};

export function currentLayout() {
  const size = { width: window.innerWidth, height: window.innerHeight };
  const editing = isEditing();
  const layout = stableLayout(lastLayout, size, { editing });
  if (!(editing && lastLayout && layout === lastLayout.layout && size.width === lastLayout.width)) lastLayout = { layout, ...size };
  return layout;
}

// Desktop keeps today's settings. Phones cap the pixel ratio, skip antialiasing where the screen is
// dense enough to hide jagged edges, and keep shadows only on capable hardware (unknown counts as weak).
export function renderQuality({ layout, devicePixelRatio, cores, memoryGb }) {
  if (!isPhone(layout)) return { pixelRatio: Math.min(devicePixelRatio, 2), shadows: true, antialias: true };
  const capable = cores !== undefined && cores >= 6 && (memoryGb === undefined || memoryGb >= 4);
  return {
    pixelRatio: Math.min(devicePixelRatio, 1.5),
    shadows: capable,
    antialias: devicePixelRatio < 2,
  };
}

export function shouldDowngrade(frameMs) {
  if (frameMs.length < DOWNGRADE_SAMPLES) return false;
  const sorted = [...frameMs].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  return median > DOWNGRADE_MEDIAN_MS;
}

export const assistantMode = (layout) => (isPhone(layout) ? 'fab' : 'panel');
