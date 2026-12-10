# 2026-12-10: Onboarding tour, spec questionnaire (branch `feature/onboarding-tour`)

## Asked
Add a first-visit tour to the editor (`configurator.html`) with 4 steps: dimensions, interior, front,
submit. Each step highlights its area and has a short explanation with Next, Skip and Don't show
again. No external library. Keyboard operable, focus managed, Escape closes it. First: open a new
branch and make an artifact with 20 spec questions, with visual examples, options and free text.

## Done
- Branch `feature/onboarding-tour` created from an up-to-date `dev`. No code yet.
- Private artifact with the 20 questions: https://claude.ai/artifact/XLNiXNojBU6NGpuUCuUEjX
  (slug `f5a6aca1-db55-4d7b-8ce8-13ae2ac8978e`). The answers are saved in its db as
  `answers/q1` … `answers/q20` ({choice, note}). Read them with db_list on collection `answers`.
  A Copy-summary button is the fallback.
- Each question has a recommended option, as a default for anything left blank.

## Context found
- The editor UI is English and LTR. Useful ids for the steps: `input-width` / `slider-*`
  (dimensions), `bay1..3-width-label`, `btn-inspect-interior`, `type-hinged` / `type-sliding`,
  `door-count-text`, tabs `tab-structure-btn` / `tab-materials-btn`, and the header
  "Request quotation" link.
- Port 8000 is used by another local app. This project's backend was running on 8001, and the
  frontend hardcodes 8000 unless `window.APP_CONFIG.apiBaseUrl` is set.

## Open
- Wait for the answers, then implement with tests (TDD), run the regression suites, do E2E in the
  browser, run security-review, and open a PR into `dev`.
