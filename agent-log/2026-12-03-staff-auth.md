# 2026-12-03: Staff authentication with Supabase (branch `feature/staff-auth`)

## Asked
Create a new branch and build an authentication system with the Supabase CLI.
Owner's choices: authentication plus a real request list, email and password, and a test user only.

## Done
- Supabase Auth config, pushed with `supabase config push`:
  - Public signup is off. Minimum password length is 12, with lower, upper and digit required.
  - `site_url` is `http://localhost:5500`.
  - Before pushing, I aligned the local email confirmation, OTP length, MFA and storage.vector
    values with the stricter remote values. The CLI template defaults would have weakened them.
    Only the 5 intended properties were pushed.
- Test staff user `staff-test@example.com`, created through the Auth admin API with a generated
  password. Its `staff_profiles` row is "Test staff". The password and email are in
  `backend/.env` as `STAFF_TEST_*`, and `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` were added
  there too. No values were printed.
- Backend:
  - `app/api/staff.py` adds `POST /api/staff/sign-in` (proxies Supabase password grant; one generic
    401 message; throttled at 10 per minute), `POST /api/staff/sign-out`, `GET /api/staff/me` and
    `GET /api/staff/requests`.
  - Bearer token check: Supabase `/auth/v1/user`, then an active `staff_profiles` row. Otherwise
    401 or 403. Without the URL and key, these endpoints answer 503.
  - `app/repositories/staff.py` holds `StaffStore`, which shares the psycopg pool.
- Frontend:
  - `js/staff/session.js` keeps the token in sessionStorage with the Supabase expiry (one hour, no
    refresh yet). Every staff page loads it first and is redirected to sign-in without a session.
    Sign-out links call the API.
  - `sign-in.js` performs a real sign-in.
  - `requests.js` renders the list from the API using textContent only, with tab counts.
    Validation shows "Not validated yet".

## Verified
- pytest: 98 passed (12 new staff tests with a mocked Supabase Auth, plus 1 DB test). node: 3 + 5.
- Against the live project through the running API, using a script that printed no secrets:
  - wrong password: 401;
  - right password: 200 ("Test staff");
  - `/api/staff/requests` returns `QR-2026-00011` and `QR-2026-00008`;
  - no token: 401;
  - public `/auth/v1/signup`: 422 `signup_disabled`.
- Browser:
  - `/staff/requests.html` without a session redirects to sign-in;
  - a wrong password shows "Email or password is incorrect".
- Successful browser sign-in and the rendered list: verified by the owner by hand. Reading the test
  password into the session was denied by the permission classifier, and I did not work around it.
- Security review: no findings.

## Open
- Request detail, versions and quotation pages still show example content (only guarded).
- No token refresh, and no real staff account yet.

## Shipped
- PR into `dev`, then `dev` -> `main` (see git history for the PR numbers).
