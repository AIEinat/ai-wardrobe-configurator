# 2026-12-10 — Admin panel spec questionnaire

## What was asked
Open a new branch to start specifying an ADMIN PANEL feature, and build an artifact with images
made of 10 questions that characterise the admin panel.

## What was done
- Branch `feature/admin-panel-spec` created from an up-to-date `dev`.
- Wrote `docs/admin-panel/questionnaire.html` (Hebrew, RTL): 10 questions, each option with a drawn
  SVG mini-mockup, a free-text note per question, a progress "chest of 10 drawers", and a
  Markdown summary with a Copy button. Answers persist in the viewer's localStorage only.
- Published as a private artifact: https://claude.ai/artifact/XgvEqvUjND8v41Moa15RgX
  (slug `f884f9f0-ebf5-4e60-8b34-9a95e985a214`).

## The 10 questions (grounded in PRD.md)
1. Roles and permissions (PRD §2 approved a single staff role)
2. Staff login method (Supabase Auth recommended)
3. Home screen: table / kanban / summary / calendar
4. Request statuses (PRD §8 proposed new, under_review, quoted, closed)
5. Request detail layout
6. How staff edit a customer's design (versions, notes, AI)
7. Quotation structure (manual price, tied to a design version)
8. Quotation delivery channel, multi-select (open decision, PRD §16)
9. Staff notifications for new requests, multi-select
10. Extras beyond MVP, multi-select (some excluded in PRD §1.3, e.g. catalog editing, decision 09)

## Verified
- Page script passes `node --check`. Not viewed in a browser in this session.
- No application code changed, so the test suites were not run.

## Open
- Waiting for the user's answers (pasted from the summary box) to write the admin-panel spec.
- Branch not pushed; no PR yet.
