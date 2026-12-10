// Run with: node --test frontend/tests/mobile-css.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const frontend = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const CUSTOMER_PAGES = ['index.html', 'configurator.html', 'interior.html', 'review.html', 'ai-proposal.html', 'confirmation.html'];
const PHYSICAL = /(^|[\s;{])(left|right)\s*:|(margin|padding|border)-(left|right)|text-align:\s*(left|right)|float:\s*(left|right)/m;

test('mobile.css exists', () => {
  assert.ok(existsSync(frontend('css/mobile.css')));
});

test('mobile.css uses logical properties only, so it is ready for RTL', () => {
  const css = readFileSync(frontend('css/mobile.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const hit = css.match(PHYSICAL);
  assert.equal(hit, null, `physical property found: ${hit?.[0]}`);
});

for (const page of CUSTOMER_PAGES) {
  test(`${page} links mobile.css and covers the safe areas`, () => {
    const html = readFileSync(frontend(page), 'utf8');
    assert.ok(html.includes('css/mobile.css'), 'links css/mobile.css');
    assert.ok(html.includes('viewport-fit=cover'), 'viewport meta has viewport-fit=cover');
    assert.ok(html.includes('interactive-widget=resizes-visual'), 'keyboard resizes only the visual viewport');
    assert.ok(html.includes('id="site-header"'), 'header has id="site-header"');
  });
}

test('phone body clears the notch on the sides (landscape)', () => {
  const css = readFileSync(frontend('css/mobile.css'), 'utf8');
  assert.match(css, /body\s*\{[^}]*padding-inline:\s*env\(safe-area-inset-left[^}]*\}/);
});
