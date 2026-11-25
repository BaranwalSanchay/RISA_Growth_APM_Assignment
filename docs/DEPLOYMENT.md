
# Deploy CampusFest Growth Center

## Local PostgreSQL

The application runs the idempotent migration in `migrations/001.sql` on startup. PostgreSQL stores each workspace under its server-derived membership key. Session tokens are hashed at rest. Versioned raw uploads and their parsed provenance are private. A workspace revision is updated by a single conditional write that includes business changes and their audit event.

For Docker Compose, create `.env.local` from `.env.example` and set a long, URL-safe `POSTGRES_PASSWORD`. Leave `APP_ORIGIN` unset or set it to the exact loopback URL you will use. The compose default is `http://localhost:3000`.

```powershell
docker compose --env-file .env.local up --build
```

Use the included PostgreSQL volume or provide `DATABASE_URL` for a managed database. The app container reads the original workbook through the read-only mount at `/app/data/raw`. The Docker build context excludes the workbook, assignment, environment files and local database. The local application can use SQLite on a persistent volume as an alternative to PostgreSQL.

## Hosted evaluator

1. Build the supplied Dockerfile on a container host that supports a long-running HTTP server and private mounted files. Make the original workbook available at `/app/data/raw/Attendee Dataset.xlsx` and preserve its SHA-256 from `data/source-manifest.json`. The service verifies the file before opening the HTTP listener.
2. Provision a PostgreSQL database with access to create the migration tables. Set `DATABASE_URL` with the provider's TLS parameters. Configure backups, a retention policy for uploaded files and rate limits at the ingress. A private mount or secrets facility supplies the workbook.
3. Set `APP_ORIGIN` to the exact public HTTPS origin and `COOKIE_SECURE=1`. Bind the app on the container's internal interface and expose it through the TLS ingress. The health probe is `GET /health`.
4. Supply a long `DEMO_ACCESS_KEY` and share it privately with authorized evaluators. Each new browser gets its own seeded workspace. The demo reset rotates that workspace and invalidates its session tokens. For member-only operation, set `DEMO_DISABLED=1` and provision accounts.
5. For Gemini, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY` in the service's private environment. Set `AI_MODEL` to choose a different tool-capable Gemini model. Allow outbound HTTPS to `generativelanguage.googleapis.com`. For OpenAI, use `AI_PROVIDER=openai`, `AI_MODEL` and `OPENAI_API_KEY`, and allow outbound HTTPS to `api.openai.com`. [Gemini API reference](https://aistudio.google.com/api-reference/generate-content) · [OpenAI Responses function calling](https://developers.openai.com/api/docs/guides/function-calling)
6. Verify the fresh-browser journey, including the dated historical replay, a renamed CSV, role changes, a forecast, and a live-model proposal with explicit approval. Re-run [the evaluation commands](EVAL_RESULTS.md).

A single application instance is the supported initial deployment. PostgreSQL serializes competing workspace mutations with a checked revision. Provider concurrency and HTTP throttling are process-local and require gateway-wide limits before scaling to multiple instances. Review the hosting provider's persistent storage and secret configuration. [Node PostgreSQL transactions](https://node-postgres.com/features/transactions) · [OpenAI Responses function calling](https://developers.openai.com/api/docs/guides/function-calling)

## Member accounts

`WORKSPACE_ACCOUNTS` is a server-only JSON array. Each entry has a unique `id`, a `workspace` slug, a supported `role`, a randomly generated hex `salt`, and a hex `passwordHash`. Generate the hash with Node's `scryptSync(password, salt, 64).toString('hex')`. Use a different random salt and a strong password per member. Members with the same workspace slug share authorized workspace records. Private preferences and conversations are keyed to the authenticated account. The current account configuration is checked on each authenticated request. Role switching is limited to demo sessions.

The system manages simulated records only. Venue occupancy, guardian consent and supervision require independent verification before using planning figures operationally.

## Deployment status

The local SQLite application and browser workflow were verified. This environment supplied no hosted database or deployment credentials, and Docker Desktop's daemon was unavailable. The supplied PostgreSQL deployment path requires a live environment for verification. A public evaluator URL has yet to be provisioned.
