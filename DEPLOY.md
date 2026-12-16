# OpsMemory standalone release

The app serves React and the ticket API on the same origin. It does not load the project’s local .env automatically.

## Server environment (host secret settings)

- HINDSIGHT_API_KEY: server-only secret. Never add it to the React app or include it in source control.
- OPSMEMORY_BANK_ID: use the private Hindsight bank `opsmemory-live` configured for this workspace. Use a bank reserved for this workspace. HINDSIGHT_BASE_URL is optional and defaults to the official Cloud API.
- DATABASE_URL: the PostgreSQL connection string from the Render database. Keep it server-side and never commit it or the local .env.
- XAI_API_KEY: server-only xAI/Grok API key used by the adaptive incident-intake agent. Never expose it to the frontend.
- XAI_MODEL: optional Grok model name, defaulting to `grok-4.7`.
- Choose the port assigned by your host. Health check: GET /health.

## User flow
Open / and sign in. Describe an issue and submit once: the app saves the ticket and checks the configured memory bank. Past verified fixes cite the original ticket. No verified match, conflicting matches, or an unavailable memory service are labeled separately, and checks shown in those states are not diagnoses. Resolving records the verified outcome locally and writes a filtered summary to Hindsight. Retry memory sync if that step fails. Indexing may delay recall; use Check history on the saved ticket.

Do not enter customer identities, secrets, or raw logs. Ticket summaries are sent to Hindsight for lookup when there is prior published history, and verified outcomes are sent when you confirm a resolution. Automated masking is a safeguard, not a complete privacy filter. Keep the bank and host private.

## Before inviting anyone
1. Confirm the sign-in gate and persistent volume on the host.
2. From a different computer, report a controlled test issue, verify the no-match message, resolve it, and verify memory sync.
3. Report the same symptoms in a new ticket. Verify the original ticket and its fix are shown. If indexing is still processing, retry the history on the new ticket rather than creating duplicates.
4. Restart once and verify both tickets still exist. No external ticket system, email, or automatic remediation is enabled.


## Memory graph summary
Open Memory graph summary and choose Get graph summary. Counts and common topics come from the live bank graph for verified fixes only. An empty graph is expected until fixes have been saved and indexed. Links are not proof of root cause.

## Run locally on Windows
Run run.cmd in the project folder and open http://127.0.0.1:8022/. Use the workspace username and password from your account setup. Configure a PostgreSQL connection in the private .env file using .env.example as a guide.

## Build and start without containers
From frontend, run npm ci and npm run build. From backend, install requirements with python -m pip install -r requirements.txt. Start with python -m uvicorn app:app --host 0.0.0.0 --port 8080 --workers 1, substituting the host-assigned port and configuring HTTPS at the host.

## Account setup
On Render, set `OPSMEMORY_BOOTSTRAP_USERNAME` (3–40 letters, digits, dots, underscores or hyphens, starting with a letter or digit) and `OPSMEMORY_BOOTSTRAP_PASSWORD` (a unique random password of 16–128 characters) as private backend environment variables and redeploy. The bootstrap account is an investigator and is created only when the accounts table is empty. Create requester accounts with `python accounts.py username --role user`, or additional investigators with `python accounts.py username --role investigator`. Changing bootstrap settings cannot reset an existing account. Remove both bootstrap variables after setup. Tickets are private to requesters; investigators can review the workspace.

From the backend folder, run python accounts.py opsmemory and follow its password prompt. Run it once on the deployed server against the same persistent database as the app. For public hosting, use HTTPS; session cookies are restricted to HTTPS outside localhost. There is no public registration endpoint.

## Separate frontend on Vercel
Import this repository and set the project Root Directory to frontend. The included vercel.json builds a static React frontend and routes its API paths through a same-origin function to https://opsmemory-j1al.onrender.com. Keep requests relative to /api; direct cross-site browser calls do not keep the application's private session cookie working consistently. The frontend contains no Hindsight credentials. A Vite development server proxies /api to the same Render service. The FastAPI server can also serve the React build directly as before.
