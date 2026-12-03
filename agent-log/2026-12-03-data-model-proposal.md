# 2026-12-03: Data model proposal (Supabase)

## Asked
The owner wants to build the app's database in Supabase and talk the data model through as
question and answer. First step: one HTML file showing the proposed model. Build nothing yet.

## Done (no code, no DB, on `dev`, nothing committed)
- `docs/data-model.html` (Hebrew, RTL): principles, SVG ERD, a card per table, what stays out of the
  DB, submission and staff-edit flows, RLS/Storage/privacy, and 9 open questions, each with a
  recommendation.
- Based on PRD section 8 and `backend/app/schemas/design.py`.

## Key proposals (not yet approved)
- The canonical design is stored whole as `jsonb` in immutable `design_versions`
  (`unique(design_id, revision)` handles edit conflicts). It is not split into component tables.
- The catalog stays in code. Versions store `catalog_version`/`rule_version`.
- Only the backend talks to Supabase. RLS is on everywhere with no `anon` policies. Artifacts go in
  a private Storage bucket and are served through signed URLs.
- Personal data lives only in `quotation_requests`.

## Verified
- Page rendered in Chrome via a temporary copy under `frontend/` (since removed): the ERD and table
  cards display correctly.

## Decisions from the Q&A
- Q1, owner's decision: customer drafts are persisted in the DB before submission. Modelled in
  `designs` as a mutable `draft` jsonb plus `draft_revision`, an anonymous `session_token_hash`
  (the raw token lives only in the browser's localStorage) and `expires_at` (pg_cron cleanup).
  Submission turns the draft into immutable `design_versions` revision 1. No PII in drafts.
  Draft TTL decided by the owner: 30 days from last activity (each save extends `expires_at`).
  Owner's decision: a draft is available only in the browser that created it (no cross-device resume,
  no share link).
- The page also gained a "מהות כל טבלה" summary table (section 3) at the owner's request.

- Q2–Q9: the owner asked me to decide, so I adopted the page's recommendations. There is no
  `ai_proposals` table. A `request_events` table was added, along with a single total price in ILS
  (VAT flag, valid_until), manual "sent" marking, a new design and request per submission,
  staff-created designs, and one staff role. Q6 (PII retention, 24 months proposed) needs legal
  sign-off and is not implemented.

## Built (branch `feature/supabase-schema`, commits 34b75c1 + 2ca68b5, PR #12 into dev)
- New Supabase org "Atelier Joinery Studio" (`ejcercogsjvbioeaxvqz`), created by me via CLI after
  the owner freed a free-plan slot.
- Project `wardrobe-configurator-dev`, ref `vcfpdlcsoxygetgasdoo`, region eu-central-1.
- DB password: a random value I generated without printing it, stored as `SUPABASE_DB_PASSWORD`
  in `backend/.env` (gitignored). The CLI refuses to create a project non-interactively without
  one. The owner can reset it in the dashboard.
- `supabase init` produced `supabase/`. The migration is
  `supabase/migrations/20261203170328_initial_schema.sql`, applied with `supabase db push --linked`.
- Access model: RLS is on for all 9 tables with no policies. anon and authenticated have no grants;
  service_role is granted explicitly. Since the 2026 Supabase change, new public tables get no Data
  API grants by default.

## Verified on the live project
- Every table has RLS on, anon and authenticated cannot select, and service_role can insert.
- The private bucket `artifacts` exists, and the cron job `delete-expired-drafts` is scheduled.
- A rolled-back smoke block passed: draft then submit, the reference format `QR-YYYY-NNNNN`, a
  customer draft without a token rejected, versions immutable, a duplicate revision rejected, a
  request pointing at another design's version rejected, and a bad email rejected. No rows were
  left behind.
- `supabase db advisors --linked`: no issues.

## Still open
- Done: suites green (pytest 73, node 5), security review clean, PR #12 open into `dev` (not merged). Other local branches were already in sync with origin.
- The backend is not wired to Supabase yet: no client, no SUPABASE_URL or secret key in `.env`,
  and the frontend still uses `sessionStorage` for drafts.
- There is no production project yet; the PRD calls for a separate one.

## Previously open questions in the page
Pre-submission drafts in the DB, `ai_proposals`, request statuses and history, quotation fields,
delivery channel, PII retention, resubmission, staff-created designs, staff roles.
