
# Deploy CampusFest Growth Center

## Local PostgreSQL

The application runs the idempotent migration in `migrations/001.sql` on startup. PostgreSQL stores each workspace under its server-derived membership key. Session tokens are hashed at rest. Versioned raw uploads and their parsed provenance are private. A workspace revision is updated by a single conditional write that includes business changes and their audit event.

For Docker Compose, create `.env.local` from `.env.example` and set a long, URL-safe `POSTGRES_PASSWORD`. Leave `APP_ORIGIN` unset or set it to the exact loopback URL you will use. The compose default is `http://localhost:3000`.

```powershell
docker compose --env-file .env.local up --build
```

Use the included PostgreSQL volume or provide `DATABASE_URL` for a managed database. The app container reads the original workbook through the read-only mount at `/app/data/raw`. The Docker build context excludes the workbook, assignment, environment files and local database. The local application can use SQLite on a persistent volume as an alternative to PostgreSQL.

## Neon backend

`neon.ts` declares Realtime for the Neon Postgres project. The app retains its existing session and workspace authorization. It uses `DATABASE_URL` for queries and `DATABASE_URL_UNPOOLED` for the startup migration when the CLI supplies both. `NEON_REALTIME_URL` and `NEON_REALTIME_SECRET` configure a server-side subscription. The browser receives only revision numbers for its own authenticated workspace and can refresh when a newer revision is available.

After `neon deploy` pulls the variables into `.env.local`, run the following from the project root. If Neon wrote to `.env`, use `--env-file=.env` in both Node commands.

```powershell
node --env-file=.env.local scripts/seed-hosted.ts
npm.cmd run build
node --env-file=.env.local tests/neon.mjs
```

The live smoke test boots the app twice, creates a task in an isolated demo workspace, checks the Realtime stream and workspace isolation, and verifies restart persistence and the workbook checksum using the hosted entry point.

## Free hosted evaluator on Render and Neon

The [Render Blueprint](../render.yaml) selects a single Free Docker web service and probes `/health`. Use a [Neon Free database](https://neon.com/blog/neon-free-plan-1-gb-per-project) for workspace persistence across restarts. Render puts idle services to sleep, so the first request after a quiet period can take about a minute. Use an account without a payment method to have Render pause the free service at the monthly bandwidth limit. [Render free tier](https://render.com/docs/free)

1. Create a dedicated Neon Free database. Set `DATABASE_URL` in your shell or an ignored local `.env.hosted` file. Use the provider's server connection URI with `sslmode=verify-full`.
2. Run `node --env-file-if-exists=.env.hosted scripts/seed-hosted.ts` from the repository root. This checks the local workbook against its manifest and inserts the verified bytes into private PostgreSQL storage. The command is safe to rerun. The hosted app reads and verifies the exact same workbook at startup. Keep `data/raw` out of the Git repository and Docker image.
3. Connect Render to the private code repository and create a Blueprint from `render.yaml`. Supply the database connection string in the Blueprint prompt. Render generates `DEMO_ACCESS_KEY` and provides the HTTPS origin through `RENDER_EXTERNAL_URL`. For a custom domain, set `APP_ORIGIN` to its exact HTTPS origin. The hosted entry point enables secure cookies and listens on the service port.
4. Add `DATABASE_URL_UNPOOLED`, `NEON_REALTIME_URL` and `NEON_REALTIME_SECRET` as private Render environment variables if Neon supplied them. To enable Copilot, add the selected providers' settings as private environment variables too. Provider requests consume each provider's quota and can incur charges on billed provider accounts. Keep Copilot unconfigured or use provider accounts with a hard free-tier limit if zero spend is required. [Render environment variables](https://render.com/docs/configure-environment-variables)
5. Once `/health` returns ready, open the assigned HTTPS URL in a fresh browser. The Blueprint sets `PUBLIC_DEMO=1`, so the root URL opens an isolated demo directly. Confirm that replay and planning work. Open `/?evaluator=1` to verify evaluator sign-in and protected features. Share the public URL freely and send the evaluator code privately.

## Hosted evaluator with a private file mount

1. Build the supplied Dockerfile on a container host that supports a long-running HTTP server and private mounted files. Make the original workbook available at `/app/data/raw/Attendee Dataset.xlsx` and preserve its SHA-256 from `data/source-manifest.json`. The service verifies the file before opening the HTTP listener.
2. Provision a PostgreSQL database with access to create the migration tables. Set `DATABASE_URL` with the provider's TLS parameters. Configure backups, a retention policy for uploaded files and rate limits at the ingress. A private mount or secrets facility supplies the workbook.
3. Set `APP_ORIGIN` to the exact public HTTPS origin and `COOKIE_SECURE=1`. Bind the app on the container's internal interface and expose it through the TLS ingress. The health probe is `GET /health`.
4. Supply a long `DEMO_ACCESS_KEY` and share it privately with authorized evaluators. Each new browser gets its own seeded workspace. The demo reset rotates that workspace and invalidates its session tokens. For member-only operation, set `DEMO_DISABLED=1` and provision accounts.
5. For Gemini, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY` in the service's private environment. Set `GEMINI_MODELS` to an ordered comma-separated model list. The built-in list is Gemini 3.8 Flash, Gemini 3.5 Flash-Lite, and Gemini 3.6 Flash. In single-provider Gemini mode, simple questions prefer a Flash-Lite model from the list when available. Include only models that your API project can access and that support function calling and structured output. The router can try the remaining Gemini models on quota, model availability, or service errors. Standard free-tier requests still consume the configured project's request and token quotas. Allow outbound HTTPS to `generativelanguage.googleapis.com`. For OpenAI, use `AI_PROVIDER=openai`, `AI_MODEL` and `OPENAI_API_KEY`, and allow outbound HTTPS to `api.openai.com`. [Gemini model catalog](https://aistudio.google.com/docs/models) · [Gemini rate limits](https://aistudio.google.com/docs/rate-limits) · [OpenAI Responses function calling](https://developers.openai.com/api/docs/guides/function-calling)
6. Verify the fresh-browser journey, including the dated historical replay, a renamed CSV, role changes, a forecast, and a live-model proposal with explicit approval. Re-run [the evaluation commands](EVAL_RESULTS.md).

Gemini receives scoped metric keys, relevant tools and bounded aggregate results. The server supplies recent dialogue when a question references it and offers paged field discovery for wide uploads. The structured answer stage uses fresh scoped evidence and a shorter system instruction. Workspace authorization, tool validation, evidence checks and draft confirmation are enforced on the server.

`GEMINI_MAX_REQUEST_BYTES` caps the serialized body at 24,576 bytes by default. The accepted range is 8,192 to 65,536 bytes. If a tool continuation is too large, Copilot tries to answer with a smaller evidence-only request. If that also exceeds the cap, it asks the user to narrow the analysis. Set `GEMINI_LOG_USAGE=1` to log request bytes and provider-reported input, output, thinking and total tokens when available. This uses response metadata and avoids a token-count API call on every request. [Gemini token counts](https://aistudio.google.com/docs/tokens)

### Quota-aware provider routing

Set `AI_PROVIDER=auto` and add server credentials for the providers you want to use. The default order is `gemini,groq,cloudflare,openrouter`. Set `AI_PROVIDER_ORDER` to change the order or restrict destinations. A single provider can also be selected explicitly. OpenAI and Mistral require explicit opt-in. Add `openai` or `mistral` to `AI_PROVIDER_ORDER` to include either in automatic fallback. OpenAI requires `OPENAI_API_KEY` and `AI_MODEL` with an OpenAI model name.

| Provider | How Copilot monitors capacity |
| --- | --- |
| Gemini | Observes quota responses and provider retry windows. Other applications using the same project also consume its allowance. [Gemini rate limits](https://aistudio.google.com/docs/rate-limits) |
| Groq | Reads remaining requests per day and tokens per minute from provider headers. The smaller unexpired fraction is used for routing. [Groq rate limits](https://console.groq.com/docs/rate-limits) |
| Cloudflare Workers AI | Estimates this process's Neuron usage from returned tokens for the default Llama model, against the 10,000-Neuron daily free allocation. The account dashboard shows actual consumption. Other models use observed throttling rather than this estimate. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| OpenRouter | Counts this process's attempts against a conservative 50-request allowance per 24-hour window. Accepts only `openrouter/free` or `:free` models and requests zero-price endpoints with data collection denied. The key API reports a dollar limit, which is separate from the free request allowance. [Free models](https://openrouter.ai/collections/free-models/) · [Key metadata](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key) |
| OpenAI | Uses HTTP rate-limit responses and retry windows. |
| Mistral | Uses rate-limit responses and skips depleted capacity briefly. The free Studio plan does not include API access. [Mistral usage and limits](https://docs.mistral.ai/admin/billing-usage/usage-limits/) |

The router follows `AI_PROVIDER_ORDER` and skips routes in cooldown or with known exhausted capacity. Gemini expands into contiguous routes at its position in that list. Each unique entry in `GEMINI_MODELS` is tried in the supplied order. The built-in pool supplies the list when `GEMINI_MODELS` is unset. Observations and estimates are process-local and reset on restart. They omit other clients and can lag under concurrent requests. Provider limits and billing remain authoritative.

Each automatic turn can fall back through the available routes on quota, service, or connection failures within the shared request deadline. If evidence is already available, a replacement provider receives it for answer synthesis. The application does not rerun the tools or send the old provider's conversation history. Configure only providers approved to process scoped Copilot prompts and aggregates.

Allow outbound HTTPS for the configured providers. Groq uses `api.groq.com`, OpenRouter uses `openrouter.ai`, Mistral uses `api.mistral.ai`, and Workers AI uses `api.cloudflare.com`. The Cloudflare token needs Workers AI inference access for the configured account.

A single application instance is the supported initial deployment. PostgreSQL serializes competing workspace mutations with a checked revision. Provider concurrency and HTTP throttling are process-local and require gateway-wide limits before scaling to multiple instances. Review the hosting provider's persistent storage and secret configuration. [Node PostgreSQL transactions](https://node-postgres.com/features/transactions) · [OpenAI Responses function calling](https://developers.openai.com/api/docs/guides/function-calling)

## Member accounts

`WORKSPACE_ACCOUNTS` is a server-only JSON array. Each entry has a unique `id`, a `workspace` slug, a supported `role`, a randomly generated hex `salt`, and a hex `passwordHash`. Generate the hash with Node's `scryptSync(password, salt, 64).toString('hex')`. Use a different random salt and a strong password per member. Members with the same workspace slug share authorized workspace records. Private preferences and conversations are keyed to the authenticated account. The current account configuration is checked on each authenticated request. Role switching is limited to demo sessions. Add an optional `displayName` for the member's sidebar profile button. Members without one see their role.

The system manages simulated records only. Venue occupancy, guardian consent and supervision require independent verification before using planning figures operationally.

## Deployment status

The [public evaluator link](https://campusfest-growth-center-dcp0.onrender.com) runs on one Render Free Docker service. Enter the evaluator code to open an isolated workspace. For this deployment, the code is saved as `DEMO_ACCESS_KEY` in the Git-ignored `.env.hosted` file. The deployed commit is `3ca9c01`. The HTTPS health route, fresh-browser flow, historical workbook hash, Neon Realtime refresh and demo reset passed. Copilot is configured with the OpenRouter free route. A live model response was not verified.
