# 2026-12-10: First-visit tour of the editor (branch `feature/onboarding-tour`)

## Asked
A first-visit tour on the editor page with 4 steps (dimensions, interior, front, send). Each step
highlights its area and shows a short note with Next, Skip and Don't show again. No library.
Keyboard operable, focus managed, Escape closes it. The owner answered a 20-question spec (see
`2026-12-10-onboarding-tour-spec.md`) and picked the recommended option on every question.

## Done
- `frontend/js/tour.js`: pure helpers (`STEPS`, `shouldAutoStart`, `stepLabel`, `useSheet`,
  `placeBubble`, `spotlightPath`) plus the DOM part.
  - The spotlight is an SVG path with one evenodd hole per target. Each hole is clipped to the
    target's visible part, because on phones the side panel is its own scroll area.
  - The bubble is `role="dialog"` with `aria-modal`, and a polite live region announces each step.
  - Tab and Shift+Tab cycle inside the bubble. Escape closes it. Focus returns to where it was.
  - The tour opens the Structure tab for steps 1-3 and puts the original tab back at the end.
- `localStorage['editor-tour']`: `done` after Done, `hidden` after Don't show again. Skip and
  Escape store nothing, so the tour shows again next visit.
- `configurator.html`:
  - `data-tour` markers on the dimensions card, bays card, door-type selector, door-count cell and
    the Request quotation link;
  - a `?` button (`#tour-help`) that reopens the tour;
  - `css/tour.css` and `js/tour.js`.
- `frontend/css/tour.css`:
  - below 640px the bubble is a bottom sheet;
  - below 480px the `?` button is hidden (the header overflowed by 30px at 390px);
  - the tour sits under the accessibility menu (z-index 9990);
  - there is extra bottom room while the sheet is open, so targets can rise above it.

## Verified
- `node --test`: a11y 3, geometry 5, tour 9 (written first, failed, then passed). pytest: 93
  passed, 5 skipped.
- E2E in Chrome on `http://127.0.0.1:5500/configurator.html`:
  - The tour auto-opens on the first visit.
  - Real mouse clicks through all 4 steps; Done stores `done` and a reload shows no tour.
  - `?` reopens it.
  - Enter advances. Tab stays in the bubble (4 tabs return to Next).
  - Escape closes it without storing anything, and focus returns to `?` when it was opened from
    there.
  - Don't show again stores `hidden`. Materials tab → tour → Structure → back to Materials.
  - Phone layout checked in a 390px iframe, because the window could not be resized.
- security-review: no findings.

## Decisions
- Finishing with Done counts as "seen", like Don't show again.
- Escape behaves like Skip.

## Open
- At under 480px there is no way to reopen the tour.
- The design shows "Could not load the design (404)" locally, because another app holds port 8000.
  This has nothing to do with the tour.
