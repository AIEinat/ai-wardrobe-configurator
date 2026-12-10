# AI Wardrobe Configurator

Design-to-quotation web app for a carpentry business. See [PRD.md](PRD.md) for the full specification.

## Layout

| Path | What |
|---|---|
| `frontend/` | Static pages in vanilla HTML, CSS and JavaScript (customer flow + `staff/`) |
| `backend/` | FastAPI application |
| `stitch/` | Raw design export from Google Stitch and the build-time design tokens |

## Branches

- `dev`: development work, will deploy to the Railway Development environment
- `main`: production, will deploy to the Railway Production environment

Railway is not connected yet. The database is Supabase (see below).

## Run locally

Backend (Python 3.13):

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
pytest
```

Frontend unit tests (Node 22):

```bash
node --test frontend/tests/
```

Health check: <http://127.0.0.1:8000/api/health>. The 3D configurator page needs the backend running: it asks `POST /api/designs` for the design it renders.

Frontend: serve the folder with any static server on port 5500 (the origin the backend allows by default):

```bash
python -m http.server 5500 --directory frontend
```

## Test on a phone

The customer pages have phone layouts from 360px wide, in portrait and landscape (`frontend/css/mobile.css`,
`frontend/js/mobile/`). To try them on a real phone on the same Wi-Fi as your computer:

```bash
python -m http.server 5500 --bind 0.0.0.0 --directory frontend
cd backend && CORS_ORIGINS="http://localhost:5500,http://127.0.0.1:5500,http://<computer-LAN-IP>:5500"   .venv/Scripts/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Then open `http://<computer-LAN-IP>:5500` on the phone. The frontend calls the backend on port 8000 of
whatever host served the page. The microphone needs HTTPS or `localhost`, so over the LAN the assistant
works by text only. On Android, `chrome://inspect` port forwarding of 5500 and 8000 keeps `localhost`
and the microphone working. Your firewall may ask to allow Python on the private network.

## Design assistant (voice and text)

Optional. The configurator and interior pages show an assistant panel: "Start talking" opens a
GPT-Live voice session in client-delegation mode, and the text box does the same without a microphone.
Both ask the backend agent for a proposal, which is applied only after you press Accept.

To enable it, put an OpenAI API key in `backend/.env` (never commit it) and restart the backend:

```
OPENAI_API_KEY=...
```

Without a key the panel reports that the assistant is not configured and the editor works as usual.
The microphone needs `http://localhost` / `127.0.0.1` or HTTPS. See `docs/voice-agent-decision.html`
for why this architecture was chosen.

## Database (Supabase)

Schema and decisions: `docs/data-model.html`; migrations in `supabase/migrations`
(apply with `supabase db push --linked`). The development project is `wardrobe-configurator-dev`.

The backend is the only client of the database. Set its connection string in `backend/.env`
(the session pooler URL from the Supabase dashboard, with the database password):

```
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require
```

With it, customer drafts are saved on the server (30 days, this browser only, behind an anonymous
token) and "Submit request for quotation" stores the request. Without it, drafts stay in the tab and
submission reports that saving is not available.

### Staff sign-in

Staff sign in with email and password through Supabase Auth; customers never sign in. Public sign-up
is disabled (`supabase/config.toml`, pushed with `supabase config push`), so staff accounts are created
by an administrator in the dashboard (Authentication > Add user) and then given a row in
`public.staff_profiles`. The backend needs the project URL and publishable key in `backend/.env`:

```
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Database tests are opt-in and roll back everything they write:

```
cd backend && TEST_DATABASE_URL=<same url> .venv/Scripts/python -m pytest -q
```

## Regenerate the stylesheet

Only needed after changing utility classes in the markup:

```bash
npx tailwindcss@3.4.17 -c stitch/tailwind.config.js -i stitch/tailwind.input.css -o frontend/css/styles.css
```
