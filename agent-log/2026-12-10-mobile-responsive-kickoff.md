# 2026-12-10 — Mobile responsiveness: kickoff

## What was asked
Start a new feature (mobile responsiveness): create a new branch and a spec artifact with 10 questions.

## What was done
- Branch `feature/mobile-responsive` created from an up-to-date `dev` (commit `aa7677d`). No code commits yet.
- Spec questionnaire published as a private artifact: https://claude.ai/artifact/5Psc6sxoqKju7XkSRyHXa2
  Answers are saved in the artifact database, document `spec/answers`
  (`answers.<question id>.pick[]` + `answers.<question id>.note`).
- The 10 questions (ids): `scope`, `devices`, `orientation`, `layout3d`, `gestures`, `perf`, `nav`, `assistant`, `rtl`, `done`.

## Findings that shaped the questions
- All 12 HTML pages (7 customer, 5 staff) already have a viewport meta and some Tailwind `sm:/md:/lg:` classes.
- The heaviest work is `configurator.html` (Three.js + OrbitControls, viewer and editing panel side by side).
- PRD line 244: no approved device matrix; interface language and RTL are still pending.

## Verified
- Read of the `spec` collection after publishing: empty (no answers yet), as expected.

## Answers received (spec/answers, version 19)
- scope: customer flow only (home, configurator, interior, review, confirmation); staff area out.
- devices: 360px minimum (user asked which devices that means; explained in chat).
- orientation: both portrait and landscape, each with its own layout.
- layout3d: full-screen 3D with a draggable bottom sheet for editing.
- gestures: one-finger orbit + pinch zoom; editing through buttons only.
- perf: adaptive quality on mobile (pixel ratio, shadows, antialiasing).
- nav: fixed bottom navigation bar with the steps (differs from the hamburger recommendation).
- assistant: floating button opening a full-screen sheet.
- rtl: no translation; write RTL-ready CSS (logical start/end properties).
- done: DevTools emulation at three widths + a real iOS Safari and Chrome Android check.

## Open
- Bottom nav bar, bottom sheet and floating assistant button all compete for the bottom edge on the
  configurator page; resolve in the plan.
- Write the implementation plan on the branch.

## Plan written
- Bottom-edge decision approved by the user: on the configurator the step bar moves to a thin top bar,
  the bottom edge belongs to the sheet, and the assistant button rides above the sheet.
- Implementation plan: `docs/superpowers/plans/2026-12-10-mobile-responsive.md` (8 tasks). Not committed yet;
  awaiting the user's review and choice of execution method.
