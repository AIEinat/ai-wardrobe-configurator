# 2026-12-02: Run the app and open the voice agent panel

## Asked
Run the project and open the voice agent window.

## Done (no code changes, on `dev`, nothing committed)
- Started the backend (`uvicorn app.main:app --port 8000`) and the static frontend
  (`http.server 5500 --directory frontend`), both as background processes of the session.
- Opened `http://localhost:5500/configurator.html` in Chrome; the "Design assistant" panel
  (Start talking + text box) renders bottom-left.

## Verified
- `GET /api/health` 200, configurator page 200, 3D wardrobe renders, `POST /api/designs` 200.
- One typed request through the panel failed: `POST /api/agent/proposals` -> 502,
  backend log `OpenAI request to /responses failed: HTTPStatusError status=401`.
- Direct `GET https://api.openai.com/v1/models` with the key from `backend/.env` -> 401
  `expired_secret_key`. The key loads cleanly (164 chars, no stray whitespace), so it is the key
  itself, not the config.

## Follow-up the same day: new key
- The owner supplied a new key in chat; it was written to `backend/.env` (gitignored) and the
  backend restarted. `GET /v1/models` -> 200, and a typed Hebrew request through the panel got a
  real Hebrew answer from the assistant.

## Open
- "Start talking" was not clicked: it needs the owner's microphone permission. Voice against the
  new key is therefore unverified.
- The new key was pasted into the chat transcript; rotate it if that transcript is ever shared.
- This file is untracked on `dev`; commit it with the next feature branch.
