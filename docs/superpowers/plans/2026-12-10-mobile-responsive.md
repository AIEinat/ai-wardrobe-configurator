# Mobile Responsiveness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the customer flow (start, 3D configurator, interior, review, AI proposal, confirmation) fully usable on phones from 360px wide, in portrait and landscape.

**Architecture:** Plain CSS in a new `frontend/css/mobile.css` (no Tailwind rebuild needed) plus small ES modules under `frontend/js/mobile/`. Each module keeps its decisions in pure, exported functions that `node --test` covers, and a thin `mount*()` function that touches the DOM. Phones get a step bar (bottom on most pages, thin top bar on the configurator), a draggable bottom sheet for the configurator inspector, a floating assistant button, and adaptive Three.js quality.

**Tech Stack:** Vanilla HTML/CSS/JS (ES modules), Three.js 0.160.0 + OrbitControls, `node:test`, FastAPI backend (unchanged except config for device testing).

**Spec:** the answered questionnaire, https://claude.ai/artifact/5Psc6sxoqKju7XkSRyHXa2 (document `spec/answers`), summarized in `agent-log/2026-12-10-mobile-responsive-kickoff.md`, plus the bottom-edge decision approved on 2026-12-10 (configurator: step bar moves to a thin top bar, bottom edge belongs to the sheet, assistant button rides above the sheet).

## Global Constraints

- Scope: customer pages only: `index.html`, `configurator.html`, `interior.html`, `review.html`, `ai-proposal.html`, `confirmation.html`. Staff pages and `accessibility.html` are untouched.
- Minimum width without compromise: **360px**. Must also hold at 375px and 390–430px. Tablets are not a separate target; they must not break.
- Both orientations work, each with its own layout (`phone-portrait`, `phone-landscape`).
- Configurator on a phone: full-screen 3D, inspector in a bottom sheet you drag up.
- Touch: one-finger orbit and pinch zoom on the model; editing only through buttons (no drag-to-edit on the model). Every sheet action also works without dragging (PRD: accessible non-drag controls).
- Performance: quality adapts automatically on phones; no user-facing toggle.
- Navigation on phones: fixed bottom step bar, except the configurator, where it is a thin top bar.
- Assistant on phones: floating button that opens the assistant full screen.
- No translation. All new CSS uses logical properties (`inset-inline-*`, `margin-inline-*`, `padding-inline-*`, `text-align: start/end`); no physical `left/right`.
- Desktop (≥768px wide and ≥500px tall) must look and behave exactly as today.
- Repo rules from `CLAUDE.md`: work on `feature/mobile-responsive`, run all suites before pushing, security review, agent log entry, PR into `dev`.

## Review Focus

1. **iOS Safari's collapsing toolbar:** `100vh` is taller than the visible area, so the sheet handle or bottom bar ends up under the toolbar. Expect: everything sits inside the visible area. Use `100dvh` with a `100vh` fallback (Task 2, check in Task 4).
2. **Rotating the phone with the sheet open or the assistant open:** expect the layout to switch and the canvas to re-fit with no stretched image and no stuck sheet height (Task 4, Task 5).
3. **On-screen keyboard** (assistant text box, number inputs in the inspector): expect the focused input to stay visible and the sheet not to jump or cover it (Task 4, Task 6).
4. **Notch and home indicator:** expect the bottom bar, sheet and floating button to clear `env(safe-area-inset-bottom)`. This needs `viewport-fit=cover` in the viewport meta (Task 2).
5. **The onboarding tour on a phone:** tour steps target inspector controls that are hidden in a collapsed sheet. Expect the sheet to open to `half` before the bubble is placed (Task 4).

---

## File map

| File | Responsibility |
|---|---|
| `frontend/js/mobile/layout.js` (new) | `layoutFor`, `renderQuality`, `shouldDowngrade`, `assistantMode`: pure decisions |
| `frontend/js/mobile/stepnav.js` (new) | step list, `currentStep`, `stepPlacement`, `mountStepNav()` |
| `frontend/js/mobile/sheet.js` (new) | `sheetHeights`, `snapSheet`, `nextSnap`, `mountSheet()`, `ensureSheetOpen()` |
| `frontend/css/mobile.css` (new) | all phone-only rules, inside the two media queries below |
| `frontend/tests/mobile-layout.test.mjs`, `mobile-stepnav.test.mjs`, `mobile-sheet.test.mjs`, `mobile-css.test.mjs` (new) | unit tests |
| `frontend/js/configurator.js` | apply quality, touches, downgrade monitor, resize hooks, mount sheet |
| `frontend/js/ai/assistant.js` | floating-button mode on phones |
| `frontend/js/tour.js` | open the sheet before targeting inspector controls |
| `frontend/js/api/client.js` | default API host follows the page host (for real-device testing) |
| 6 customer HTML pages | link `mobile.css`, add `viewport-fit=cover`, add a few ids/classes, load `stepnav.js` |

The two media queries used everywhere (they mirror `layoutFor`):

```css
/* phone-portrait */  @media (max-width: 767px) and (min-height: 500px), (max-width: 767px) and (orientation: portrait) { … }
/* phone-landscape */ @media (max-height: 499px) and (orientation: landscape) { … }
```

---

### Task 1: Layout and quality decisions

**Files:**
- Create: `frontend/js/mobile/layout.js`
- Test: `frontend/tests/mobile-layout.test.mjs`

**Interfaces:**
- Produces:
  - `layoutFor({ width: number, height: number }) => 'desktop' | 'phone-portrait' | 'phone-landscape'`
  - `renderQuality({ layout, devicePixelRatio: number, cores?: number, memoryGb?: number }) => { pixelRatio: number, shadows: boolean, antialias: boolean }`
  - `shouldDowngrade(frameMs: number[]) => boolean`
  - `assistantMode(layout) => 'panel' | 'fab'`
  - `currentLayout() => layoutFor({ width: innerWidth, height: innerHeight })` (DOM helper, not unit-tested)

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutFor, renderQuality, shouldDowngrade, assistantMode } from '../js/mobile/layout.js';

test('layoutFor: phones in portrait', () => {
  assert.equal(layoutFor({ width: 360, height: 780 }), 'phone-portrait');
  assert.equal(layoutFor({ width: 390, height: 844 }), 'phone-portrait');
  assert.equal(layoutFor({ width: 767, height: 1024 }), 'phone-portrait');
});
test('layoutFor: short and wide is phone-landscape', () => {
  assert.equal(layoutFor({ width: 844, height: 390 }), 'phone-landscape');
  assert.equal(layoutFor({ width: 640, height: 360 }), 'phone-landscape');
});
test('layoutFor: tablets and desktops stay desktop', () => {
  assert.equal(layoutFor({ width: 768, height: 1024 }), 'desktop');
  assert.equal(layoutFor({ width: 1366, height: 768 }), 'desktop');
});
test('renderQuality: desktop is unchanged from today', () => {
  assert.deepEqual(renderQuality({ layout: 'desktop', devicePixelRatio: 3 }), { pixelRatio: 2, shadows: true, antialias: true });
});
test('renderQuality: phones cap pixel ratio at 1.5 and skip antialias on dense screens', () => {
  const q = renderQuality({ layout: 'phone-portrait', devicePixelRatio: 3, cores: 8, memoryGb: 8 });
  assert.deepEqual(q, { pixelRatio: 1.5, shadows: true, antialias: false });
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 1 }).antialias, true);
});
test('renderQuality: weak or unknown phones drop shadows', () => {
  assert.equal(renderQuality({ layout: 'phone-landscape', devicePixelRatio: 2, cores: 4, memoryGb: 8 }).shadows, false);
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 2, cores: 8, memoryGb: 3 }).shadows, false);
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 2 }).shadows, false);
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 2, cores: 6 }).shadows, true);
});
test('shouldDowngrade: needs 60 samples and a median over 40 ms', () => {
  assert.equal(shouldDowngrade(Array(59).fill(100)), false);
  assert.equal(shouldDowngrade(Array(60).fill(41)), true);
  assert.equal(shouldDowngrade([...Array(31).fill(16), ...Array(29).fill(200)]), false);
});
test('assistantMode: panel on desktop, floating button on phones', () => {
  assert.equal(assistantMode('desktop'), 'panel');
  assert.equal(assistantMode('phone-portrait'), 'fab');
  assert.equal(assistantMode('phone-landscape'), 'fab');
});
```

- [ ] **Step 2: Run** `node --test frontend/tests/mobile-layout.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `frontend/js/mobile/layout.js`.** Rules: `phone-landscape` when `height < 500 && width > height`; else `phone-portrait` when `width < 768`; else `desktop`. Shadows on phones only when `cores >= 6` and (`memoryGb` unknown or `>= 4`). `antialias` on phones only when `devicePixelRatio < 2`.
- [ ] **Step 4: Run the same command.** Expected: all pass.
- [ ] **Step 5: Commit** `feat(mobile): layout and render-quality decisions`.

---

### Task 2: Base phone stylesheet and page wiring

**Files:**
- Create: `frontend/css/mobile.css`, `frontend/tests/mobile-css.test.mjs`
- Modify: the 6 customer pages (head and header only)

**Interfaces:**
- Produces: CSS custom property `--mobile-bottom-offset` (px, default `0px`), set on `:root` by Tasks 3 and 4 and read by Task 6. Class `has-bottom-nav` on `<body>`. `<header>` gets `id="site-header"` on each page.

- [ ] **Step 1: Write the failing test** `mobile-css.test.mjs`. It reads `frontend/css/mobile.css` and asserts:
  - the file exists;
  - it does not match `/(^|[\s;{])(left|right)\s*:|(margin|padding|border)-(left|right)|text-align:\s*(left|right)|float:\s*(left|right)/m`;
  - every customer page (list the 6 files) contains `css/mobile.css` and `viewport-fit=cover`.
- [ ] **Step 2: Run** `node --test frontend/tests/mobile-css.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Create `mobile.css`** with:
  - `:root { --mobile-bottom-offset: 0px }`;
  - inside both phone media queries:
    - header height from `5rem` to `3.5rem` (`#site-header > div { height: 3.5rem; padding-inline: 1rem }`);
    - hide the header subtitle line and the header's secondary buttons, keeping the primary one;
    - `main` padding-top matched to the header;
    - `.has-bottom-nav { padding-block-end: calc(56px + env(safe-area-inset-bottom)) }`;
    - all full-height blocks use `height: 100vh; height: 100dvh` fallbacks;
    - the footer stacks and centers.
- [ ] **Step 4: Wire the pages.** On each of the 6 pages:
  - viewport meta becomes `width=device-width, initial-scale=1.0, viewport-fit=cover`;
  - add `<link href="css/mobile.css" rel="stylesheet"/>` after `a11y.css`;
  - add `id="site-header"` to the `<header>`.
- [ ] **Step 5: Run the test.** Expected: PASS. Open `index.html` at 1366×768 and check that it is visually unchanged from `dev`.
- [ ] **Step 6: Commit** `feat(mobile): base phone stylesheet and viewport setup`.

---

### Task 3: Step navigation bar

**Files:**
- Create: `frontend/js/mobile/stepnav.js`, `frontend/tests/mobile-stepnav.test.mjs`
- Modify: `index.html`, `configurator.html`, `interior.html`, `review.html`, `ai-proposal.html` (add `<script type="module" src="js/mobile/stepnav.js"></script>`); `frontend/css/mobile.css` (bar styles)

**Interfaces:**
- Consumes: `layoutFor`, `currentLayout` from Task 1.
- Produces:
  - `CUSTOMER_STEPS = [{ n: 1, label: 'Start', href: 'index.html' }, { n: 2, label: '3D configurator', href: 'configurator.html' }, { n: 3, label: 'Interior layout', href: 'interior.html' }, { n: 4, label: 'Review & request', href: 'review.html' }]` (labels copied from today's desktop nav);
  - `currentStep(pathname: string) => 1|2|3|4|null`;
  - `stepPlacement(pathname: string) => 'top' | 'bottom' | null`;
  - `mountStepNav()`: auto-runs on import.

- [ ] **Step 1: Write the failing tests.**
  - `currentStep`: `'/'`→1, `'/index.html'`→1, `'/configurator.html'`→2, `'/ai-proposal.html'`→2, `'/interior.html'`→3, `'/review.html'`→4, `'/confirmation.html'`→null, `'/staff/requests.html'`→null.
  - `stepPlacement`: `'/configurator.html'`→`'top'`, `'/interior.html'`→`'bottom'`, `'/confirmation.html'`→null.
  - `CUSTOMER_STEPS` has 4 entries, `n` values 1 to 4.
- [ ] **Step 2: Run** `node --test frontend/tests/mobile-stepnav.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** `mountStepNav()`:
  - does nothing when `stepPlacement` is null or the layout is `desktop`;
  - otherwise appends `<nav aria-label="Steps" class="m-stepnav m-stepnav--{placement}">` with 4 links, each showing the number and label (label hidden under 380px), and `aria-current="step"` on the current one;
  - for `bottom` it adds `has-bottom-nav` to `body` and sets `--mobile-bottom-offset: 56px`;
  - re-evaluates on `resize` (remove when switching to desktop);
  - completed steps (n < current) are styled as done.
- [ ] **Step 4: Style it in `mobile.css`.**
  - Bottom bar: `position: fixed; inset-inline: 0; inset-block-end: 0; height: calc(56px + env(safe-area-inset-bottom)); padding-block-end: env(safe-area-inset-bottom)`, background `surface`, top shadow, 44px minimum touch targets.
  - Top bar: `position: fixed; inset-block-start: 3.5rem; height: 36px`, compact numbers only, current label shown.
  - Desktop gets nothing, because all rules sit inside the phone media queries.
- [ ] **Step 5: Run the test**, then check in DevTools at 360×780: on `interior.html` the bar is at the bottom, step 3 is current, and no content is hidden behind it. On `confirmation.html` there is no bar.
- [ ] **Step 6: Commit** `feat(mobile): step navigation bar for phones`.

---

### Task 4: Configurator phone layout and bottom sheet

**Files:**
- Create: `frontend/js/mobile/sheet.js`, `frontend/tests/mobile-sheet.test.mjs`
- Modify:
  - `frontend/configurator.html`: add `id="cfg-workspace"` on the `h-[calc(100vh-80px)]` wrapper, `id="cfg-viewport"` on the 62% column, `id="cfg-inspector"` on the 38% column, and `class="cfg-topbar"` on the viewport's top control bar;
  - `frontend/js/configurator.js` (mount the sheet);
  - `frontend/js/tour.js`;
  - `frontend/css/mobile.css`.

**Interfaces:**
- Consumes: `currentLayout` (Task 1), `--mobile-bottom-offset` (Task 2).
- Produces:
  - `SNAPS = ['peek', 'half', 'full']`;
  - `sheetHeights(areaHeight: number) => { peek: 88, half: Math.round(areaHeight * 0.5), full: areaHeight - 24 }`;
  - `snapSheet({ height: number, velocity: number, heights }) => 'peek'|'half'|'full'`. `velocity` is px/ms, positive means growing. When `|velocity| > 0.5` (a flick), return the first snap strictly beyond `height` in the direction of motion, or the last snap in that direction if there is none; otherwise the nearest snap wins.
  - `nextSnap(snap) => 'peek'→'half'→'full'→'peek'`;
  - `mountSheet(inspectorEl, { onResize(heightPx) }) => { setSnap(snap), getSnap(), destroy() }`;
  - `ensureSheetOpen(min = 'half')`: module-level, a no-op when no sheet is mounted.

- [ ] **Step 1: Write the failing tests.**
  - `sheetHeights(700)` is `{ peek: 88, half: 350, full: 676 }`.
  - `snapSheet` with heights from 700:
    - `height 300, velocity 0` gives `'half'`;
    - `height 120, velocity 0` gives `'peek'`;
    - `height 200, velocity 0.8` gives `'half'`;
    - `height 360, velocity 0.8` gives `'full'`;
    - `height 300, velocity -0.8` gives `'peek'`;
    - `height 690, velocity 0.8` gives `'full'`;
    - `height 690, velocity 0` gives `'full'`.
  - `nextSnap` cycles `peek`→`half`→`full`→`peek`.
- [ ] **Step 2: Run** `node --test frontend/tests/mobile-sheet.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the pure functions**, then `mountSheet`:
  - Inserts a handle `<button class="m-sheet-handle" aria-label="Configuration panel" aria-expanded>` at the top of `#cfg-inspector`.
  - Pointer drag on the handle (`pointerdown`/`move`/`up`, `setPointerCapture`) sets the height live. On release, velocity is computed from the last 100 ms and the sheet snaps.
  - A click without movement calls `nextSnap` (the non-drag path). `aria-expanded` is false only at `peek`.
  - Writes the height to `#cfg-inspector` style and to `--mobile-bottom-offset`, and calls `onResize`.
  - Recomputes heights on `resize` and `visualViewport.resize`, keeping the current snap name.
  - When a focused input is inside the sheet and the visual viewport shrinks (keyboard open), it scrolls that input into view instead of resizing the sheet.
- [ ] **Step 4: Add the phone CSS for the configurator.**
  - Portrait:
    - `#cfg-workspace`: `position: fixed; inset-block-start: calc(3.5rem + 36px); inset-block-end: 0; inset-inline: 0; height: auto`;
    - `#cfg-viewport`: `height: 100%`;
    - `#cfg-inspector`: `position: absolute; inset-inline: 0; inset-block-end: 0; height: 88px; border-radius: 16px 16px 0 0; padding-block-end: env(safe-area-inset-bottom); transition: height .25s` (no transition under `prefers-reduced-motion`);
    - `.cfg-topbar`: one row, `flex-wrap: nowrap; overflow-x: auto`;
    - the width tape stays, the other dimension overlays hide.
  - Landscape: no sheet. `#cfg-workspace` becomes a row: viewport `flex: 1`, inspector `inline-size: min(40%, 360px); block-size: 100%; overflow-y: auto`, and the handle is hidden.
- [ ] **Step 5: Mount the sheet from `configurator.js`.** Mount it when `currentLayout() === 'phone-portrait'`, and destroy or re-mount it on layout change. Call the existing `resize()` from `onResize` only when the canvas size actually changes. The canvas stays full height under the sheet, so no resize is normally needed.
- [ ] **Step 6: Wire the tour.** In `tour.js`, before placing a bubble whose target is inside `#cfg-inspector`, call `ensureSheetOpen('half')` (dynamic import of `./mobile/sheet.js`) and place it on the next animation frame.
- [ ] **Step 7: Verify.**
  - Run the sheet test: PASS.
  - At 360×780: drag the sheet through the three snaps, tap the handle to cycle, and check that the first tour step is visible.
  - Rotate to 780×360 (side panel, no handle) and back. The sheet returns to its last snap and the canvas is not stretched.
  - At 1366×768 the page is unchanged.
- [ ] **Step 8: Commit** `feat(mobile): configurator bottom sheet and phone layouts`.

---

### Task 5: 3D view on phones (touch and adaptive quality)

**Files:**
- Modify: `frontend/js/configurator.js:38-53` (renderer and controls), `:274-303` (resize and loop); `frontend/configurator.html` (hint text)

**Interfaces:**
- Consumes: `currentLayout`, `renderQuality`, `shouldDowngrade` (Task 1).

- [ ] **Step 1: Renderer.** Create the renderer with `renderQuality({ layout: currentLayout(), devicePixelRatio, cores: navigator.hardwareConcurrency, memoryGb: navigator.deviceMemory })`:
  - `antialias` from the result;
  - `setPixelRatio(q.pixelRatio)`;
  - `shadowMap.enabled = q.shadows`.

  On desktop this gives exactly today's values (Task 1 test).
- [ ] **Step 2: Touches.** Set `controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE }`, so pinch zooms and two fingers never pan the model off-screen. Keep `enablePan` for mouse.
- [ ] **Step 3: Downgrade monitor.** In `frame()`, while the layout is a phone, push frame deltas into a 60-sample ring. When `shouldDowngrade(samples)` is true, run once: `setPixelRatio(1)`, `shadowMap.enabled = false`, mark materials for update, and stop sampling.
- [ ] **Step 4: Resize.** Also listen to `orientationchange` and `visualViewport` `resize`, and call `resize()` on the next animation frame so the container has its new size. Re-apply `setPixelRatio` from `renderQuality` when the layout changes.
- [ ] **Step 5: Hint.** Add a phone-only hint inside the bottom HUD: "Drag to rotate · Pinch to zoom · Tap a door to open it". Show it only in the phone media queries, and hide the desktop mouse hint there. On phones, hide the rules-status card text below 380px and keep the icon and badge.
- [ ] **Step 6: Verify.**
  - Run `node --test frontend/tests/`: all PASS.
  - With DevTools touch emulation at 390×844: one-finger drag rotates, shift-drag pinch zooms, and tapping a door opens it.
  - Under Performance → CPU 6× slowdown, a console log line `quality downgraded` appears once. Log it only when `?debug` is in the URL.
- [ ] **Step 7: Commit** `feat(mobile): touch controls and adaptive 3D quality`.

---

### Task 6: Assistant as a floating button on phones

**Files:**
- Modify: `frontend/js/ai/assistant.js:24-64`, `frontend/css/mobile.css`

**Interfaces:**
- Consumes: `assistantMode`, `currentLayout` (Task 1), `--mobile-bottom-offset` (Tasks 3 and 4).

- [ ] **Step 1: In `mountAssistant`,** when `assistantMode(currentLayout()) === 'fab'`:
  - The panel gets class `m-assistant` and starts `hidden`.
  - Add `<button class="m-assistant-fab" aria-label="Open design assistant" aria-expanded="false">` with the `auto_awesome` icon.
  - Opening shows the panel full screen with a close button in its header, moves focus to the text input, and sets `aria-expanded`.
  - Closing (close button or `Escape`) hides the panel and returns focus to the floating button.
  - A live voice call keeps running while the panel is closed. The floating button shows a pulsing dot while a call is live.
  - Re-evaluate on resize. Switching to desktop restores today's panel.
- [ ] **Step 2: Add the CSS.**
  - `.m-assistant-fab { position: fixed; inset-inline-end: 16px; inset-block-end: calc(var(--mobile-bottom-offset) + 16px + env(safe-area-inset-bottom)); inline-size: 56px; block-size: 56px; border-radius: 50%; transition: inset-block-end .25s }`.
  - `.m-assistant`: `position: fixed; inset: 0; inline-size: auto; max-inline-size: none; border-radius: 0; padding-block: env(safe-area-inset-top) env(safe-area-inset-bottom); overflow-y: auto`, with the text form pinned to the bottom.
- [ ] **Step 3: Verify.**
  - At 360×780 on `configurator.html`, the button sits above the sheet and moves with it at each snap.
  - On `interior.html` it sits above the bottom step bar.
  - Open the assistant, type in the box with the emulated keyboard (DevTools: shrink the viewport height), and check that the input stays visible. `Escape` closes it.
  - At 1366×768 the panel is unchanged.
- [ ] **Step 4: Commit** `feat(mobile): floating design assistant on phones`.

---

### Task 7: Remaining pages at 360px

**Files:**
- Modify: `frontend/index.html`, `interior.html`, `review.html`, `ai-proposal.html`, `confirmation.html`, `frontend/css/mobile.css`

- [ ] **Step 1: Find the problems.** For each page, at 360×780 and 780×360, run this in the DevTools console:
  ```js
  [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1)
  ```
  Write down each offending element, plus any touch target under 44×44px and any text under 12px.
- [ ] **Step 2: Fix each one in `mobile.css`.** Use the page's existing ids or add a short id. Only use Tailwind classes that already exist in `styles.css`; adding new utilities would need the rebuild command in the README. The interior page's bay editor gets horizontal scroll inside its own container, never on the page.
- [ ] **Step 3: Verify.** Re-run the snippet: an empty array on every page at both sizes and at 375×667, with the a11y menu's largest text size too. Desktop is unchanged.
- [ ] **Step 4: Commit** `fix(mobile): no horizontal overflow on customer pages at 360px`.

---

### Task 8: Real-device testing, full verification and PR

**Files:**
- Modify: `frontend/js/api/client.js:2`, `README.md` (new "Test on a phone" section)

- [ ] **Step 1: API host.** Change the default to `` window.APP_CONFIG?.apiBaseUrl ?? `${location.protocol}//${location.hostname}:8000` ``. On desktop this still resolves to `localhost:8000` or `127.0.0.1:8000`, which are both already allowed origins.
- [ ] **Step 2: README.** Document the steps:
  - `python -m http.server 5500 --bind 0.0.0.0 --directory frontend`;
  - `uvicorn app.main:app --host 0.0.0.0 --port 8000`, with `CORS_ORIGINS` extended by `http://<computer-LAN-IP>:5500`;
  - open `http://<LAN-IP>:5500` on the phone.

  Note that the microphone needs HTTPS or localhost, so on a LAN the voice button reports it is unavailable and text works. On Android, `chrome://inspect` port forwarding of 5500 and 8000 keeps `localhost` and the microphone working.
- [ ] **Step 3: Regression.** Run:
  - `cd backend && .venv/Scripts/python -m pytest -q`;
  - `node --test frontend/tests/`.

  Expected: everything passes, including the existing `geometry`, `tour` and `a11y` suites.
- [ ] **Step 4: End to end in emulation**, at 360×780, 390×844 and 844×390, with the backend running. Walk the whole flow:
  - start;
  - configurator: change width, open the doors, use each sheet snap, start the tour;
  - interior: edit a bay;
  - review: submit (or the "saving not available" message without a database);
  - confirmation.

  Record the results in the agent log.
- [ ] **Step 5: Real devices.** Walk the same flow on iPhone Safari and Android Chrome, in both orientations. Record the device models, OS versions and results.
- [ ] **Step 6: Security review.** Run the `security-review` skill on the branch and fix the findings.
- [ ] **Step 7: Agent log.** Write `agent-log/2026-12-??-mobile-responsive.md` per `CLAUDE.md` §4.
- [ ] **Step 8: Push and PR.** Push `feature/mobile-responsive` and open a PR into `dev` with the verification summary.
