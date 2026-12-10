# 2026-12-10 — Admin panel spec from questionnaire answers

## Asked
The user pasted the questionnaire answers (see `docs/admin-panel/spec.md` §1).

## Done
- Wrote `docs/admin-panel/spec.md` on branch `feature/admin-panel-spec`, built on what already
  exists: Supabase email/password staff sign-in, `GET /api/staff/requests`, DB enum
  `request_status` (4 values), `request_events` (status changes only), `quotations.amount` single
  field, `delivery_channel` already allows `email`. `frontend/staff/request.html` and
  `quotation.html` are static mockups not wired to the API.

## Decisions and reasons
- Spec written in English to match PRD.md; questionnaire stays Hebrew.
- Flagged three conflicts with the PRD: C1 roles by area (PRD §2 says one role), C2 view and notes
  only (PRD FR-08 / AC-09 say staff edit and version), C3 open/closed statuses (replaces a proposal
  only).
- Proposed a permission matrix (sales / design / production) and that alerts carry only a
  reference and link, so no customer data passes through the WhatsApp/SMS provider.

## Open
- The user must confirm C1, C2, the permission matrix, on-duty selection, the messaging and email
  providers, and the close outcome (spec §9). Then update PRD.md and start implementation in the
  order in spec §10.
- Branch not pushed; no PR yet.

## Update: approvals (same day)
- The user approved C2 ("2 מאשרת"), the permission matrix, and then C1 ("1+1", read as
  "item 1 too").
- PRD.md updated: overview, decision 12, §2 (role matrix), §3.3, FR-05 (no staff edits), FR-06,
  FR-08, §6, §8 statuses (`open`/`closed`), API table (staff versions endpoint removed), AC-09,
  phase 7. Spec marked approved; §9 now holds only the open provider and close-outcome decisions.
- Next: implementation step 1 (roles, RLS, status migration) on a new branch from `dev`, after this
  spec branch is merged by PR.

## Update: PR and running the app
- `origin` (JonathanZouari) refuses pushes from the `AIEinat` account (403). Pushed to the `fork`
  remote and opened PR #27 from `AIEinat:feature/admin-panel-spec` into `dev`:
  https://github.com/JonathanZouari/ai-wardrobe-configurator/pull/27 (same route as PR #26).
- Before the PR: backend pytest 93 passed / 5 skipped, geometry tests 5/5, security-review with no
  findings (docs and a standalone page only).
- Run: backend (8000) and frontend (5500) were already running from an earlier session; 5500
  serves this repo's frontend. Smoke: `/api/health` ok, `/api/catalog` ok, `POST /api/designs`
  built an 18-component hinged 1800×2400×600 design, customer and staff pages return 200.
- Local `backend/.env` has DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and
  OPENAI_API_KEY empty, so locally: staff sign-in answers 503 ("not configured"), submissions
  are unavailable, drafts stay in the browser, and the assistant is off.
