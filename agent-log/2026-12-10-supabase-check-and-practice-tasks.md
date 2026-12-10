# 2026-12-10 – Supabase check, run app, practice tasks

**Asked:** check the Supabase connection and the app, run the app, then write graded practice tasks (easy to complex, including adding agents) as an HTML file.

**Done (branch `feature/design-photos`, nothing committed):**
- Read-only Supabase probe: Postgres connects (tables quotation_requests, design_photos, staff_profiles exist), Auth `/auth/v1/settings` 200, Storage bucket `design-photos` exists and is private.
- Frontend served on 5500. Backend could not bind 8000: another python process (PID 203208, not this app, 404 on `/api/health`) holds it. Backend started on 8001 instead: health ok, sign-in with a fake user returns 401 from Supabase, staff list without a token returns 401.
- Wrote `docs/practice-tasks.html`, then rewrote it on request as 13 spoon-fed tasks (run, branding, loading/error states, accessibility, mobile, dark mode, onboarding, UX review by agent, test-runner subagent, text AI assistant, voice agent, multi-agent PR review, Railway deploy). Each task: plain-language summary, goal, numbered steps, copyable Claude Code prompt, checks. Progress saved in localStorage.

**Open:**
- The frontend hardcodes `http://127.0.0.1:8000` (`frontend/js/api/client.js:2`), so the browser app does not work while port 8000 is taken. Practice task 13 (Railway) asks for it to be configurable.
- `docs/practice-tasks.html` and `docs/session-prompts-2026-12-03.html` are untracked.
