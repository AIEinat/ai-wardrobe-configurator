# 2026-12-03: Connect the app to Supabase (drafts and quotation requests)

## Asked
Connect the app on `dev` to the Supabase database. Until now only the schema existed.

## Done (branch `feature/supabase-connection` from `dev`)
- Backend
  - Uses `psycopg[binary,pool]` 3.3.9 with a direct Postgres connection through the session pooler.
    `DATABASE_URL` lives in `backend/.env` (gitignored). I composed it from the pooler URL and the
    generated DB password without printing either.
  - `app/repositories/drafts.py` holds `DraftStore`, with create, get, save (optimistic
    `draft_revision`, 409 on conflict) and submit. Submit is one transaction: the idempotency key is
    checked first, then the draft is revalidated with Pydantic, then it writes `design_versions`
    revision 1, sets `designs` to submitted, and inserts `quotation_requests`. It returns the
    `QR-YYYY-NNNNN` reference.
  - Token: `secrets.token_urlsafe(32)`. Only its SHA-256 is stored. An unknown id, a wrong token, an
    expired draft and a submitted draft all return the same 404.
  - `app/api/drafts.py` adds `POST /api/drafts`, `GET|PUT /api/drafts/{id}` (header
    `X-Draft-Token`) and `POST /api/requests`. Phone is normalised; email and name are validated as
    in the DB constraints. POSTs are rate-limited (`DRAFT_REQUESTS_PER_MINUTE`, default 30).
  - Without `DATABASE_URL` these endpoints answer 503 and the editor works as before.
    `tests/conftest.py` blanks `DATABASE_URL`, so tests never use `.env`. Database tests opt in with
    `TEST_DATABASE_URL` and roll back.
  - CORS now allows PUT and the `X-Draft-Token` header.
- Frontend
  - `js/state/draft.js` keeps the tab copy in sessionStorage. The token session `{id, token,
    revision}` is in localStorage and every change is synced to the server. A 404 starts a new
    server draft. On a 409, this tab's latest state wins (marked as a shortcut in the code).
  - Creation and edits await the server save. Without this, the start page navigated before the
    save finished and the browser cancelled it; this was found in E2E.
  - `restoreFromServer()` brings the draft back after the tab was closed (used by `ensureDraft` and
    the start page).
  - `submitDraft()` saves the exact state, then submits with an idempotency key per draft
    (sessionStorage), then clears the draft.
  - `review.js` is now a module: it submits and shows errors in `#submitError` (role=alert).
    `confirmation.js` shows the real reference from `?ref=`, and only if it matches the format.
- README and `.env.example` document `DATABASE_URL` and the DB tests.

## Verified
- pytest: 86 passed, including 4 DB tests against the dev project, which left no rows. node: a11y
  3/3, geometry 5/5.
- E2E in Chrome against the running backend and the dev Supabase project:
  - new design: server draft created (revision 1);
  - width +100: revision 2 on the server;
  - cleared the tab copy and reopened: the draft was restored from the server (width 2500);
  - review form submitted: confirmation shows `QR-2026-00008`;
  - DB: request `new`, design `submitted` with the draft and token hash cleared, version 1
    `customer` with width 2500; no drafts left.
- One test request remains in the dev DB: `QR-2026-00008`, "E2E Test Customer", e2e-test@example.com.
  It cannot be deleted because versions are immutable by design.
- The browser cached the old JS modules, so a hard reload was needed. Customers will hit the same
  thing after a deploy (no cache-busting yet).

## Open
- No validation engine yet (PRD phase 4), so `validation_results` is not written on submit.
- Staff dashboard reading requests, PII retention job, and production Supabase project.
- No artifacts (PDF/BOM) are generated on submit yet.
