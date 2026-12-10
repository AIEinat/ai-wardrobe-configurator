// Phone step bar: the four customer steps, fixed at the bottom of the screen, or as a thin bar under
// the header on the configurator (its bottom edge belongs to the editing sheet). Desktop keeps its
// own header navigation, so nothing is added there.
import { currentLayout, isPhone } from './layout.js';

export const CUSTOMER_STEPS = [
  { n: 1, label: 'Start', href: 'index.html' },
  { n: 2, label: '3D configurator', href: 'configurator.html' },
  { n: 3, label: 'Interior layout', href: 'interior.html' },
  { n: 4, label: 'Review & request', href: 'review.html' },
];

const PAGE_STEP = {
  '': 1, 'index.html': 1, 'configurator.html': 2, 'ai-proposal.html': 2, 'interior.html': 3, 'review.html': 4,
};

export function currentStep(pathname) {
  const parts = pathname.split('/');
  if (parts.length > 2 && parts[1] === 'staff') return null;
  return PAGE_STEP[parts[parts.length - 1]] ?? null;
}

export function stepPlacement(pathname) {
  const step = currentStep(pathname);
  if (step === null) return null;
  return pathname.endsWith('configurator.html') ? 'top' : 'bottom';
}

const BOTTOM_NAV_PX = 56;

export function mountStepNav() {
  const placement = stepPlacement(location.pathname);
  if (!placement) return;
  const current = currentStep(location.pathname);
  let nav = null;

  function build() {
    nav = document.createElement('nav');
    nav.className = `m-stepnav m-stepnav--${placement}`;
    nav.setAttribute('aria-label', 'Steps');
    const list = document.createElement('ol');
    CUSTOMER_STEPS.forEach((step) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = step.href;
      link.className = step.n < current ? 'is-done' : step.n === current ? 'is-current' : '';
      if (step.n === current) link.setAttribute('aria-current', 'step');
      const num = document.createElement('span');
      num.className = 'm-stepnav__n';
      num.textContent = String(step.n);
      const label = document.createElement('span');
      label.className = 'm-stepnav__label';
      label.textContent = step.label;
      link.append(num, label);
      item.append(link);
      list.append(item);
    });
    nav.append(list);
    document.body.append(nav);
    if (placement === 'bottom') {
      document.body.classList.add('has-bottom-nav');
      document.documentElement.style.setProperty('--mobile-bottom-offset', `${BOTTOM_NAV_PX}px`);
    }
  }

  function teardown() {
    nav?.remove();
    nav = null;
    if (placement === 'bottom') {
      document.body.classList.remove('has-bottom-nav');
      document.documentElement.style.removeProperty('--mobile-bottom-offset');
    }
  }

  const sync = () => {
    const phone = isPhone(currentLayout());
    if (phone && !nav) build();
    else if (!phone && nav) teardown();
  };
  sync();
  window.addEventListener('resize', sync);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') mountStepNav();
