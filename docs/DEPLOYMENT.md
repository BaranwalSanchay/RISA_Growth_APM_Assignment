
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
5. For Gemini, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY` in the service's private environment. `AI_MODEL` sets the primary model for complex questions and defaults to Gemini 3.8 Flash. The built-in pool also includes Gemini 3.5 Flash-Lite for simple questions and Gemini 3.6 Flash. Set `GEMINI_MODELS` to a comma-separated list to replace the built-in alternatives. Include only models that your API project can access and that support function calling and structured output. The router tries at most one alternate on quota, model availability, or service errors when it can switch without replaying model history. Standard free-tier requests still consume the configured project's request and token quotas. Allow outbound HTTPS to `generativelanguage.googleapis.com`. For OpenAI, use `AI_PROVIDER=openai`, `AI_MODEL` and `OPENAI_API_KEY`, and allow outbound HTTPS to `api.openai.com`. [Gemini model catalog](https://aistudio.google.com/docs/models) · [Gemini rate limits](https://aistudio.google.com/docs/rate-limits) · [OpenAI Responses function calling](https://developers.openai.com/api/docs/guides/function-calling)
6. Verify the fresh-browser journey, including the dated historical replay, a renamed CSV, role changes, a forecast, and a live-model proposal with explicit approval. Re-run [the evaluation commands](EVAL_RESULTS.md).

Gemini receives scoped metric keys, relevant tools and bounded aggregate results. The server supplies recent dialogue when a question references it and offers paged field discovery for wide uploads. The structured answer stage uses fresh scoped evidence and a shorter system instruction. Workspace authorization, tool validation, evidence checks and draft confirmation are enforced on the server.

`GEMINI_MAX_REQUEST_BYTES` caps the serialized body at 24,576 bytes by default. The accepted range is 8,192 to 65,536 bytes. If a tool continuation is too large, Copilot tries to answer with a smaller evidence-only request. If that also exceeds the cap, it asks the user to narrow the analysis. Set `GEMINI_LOG_USAGE=1` to log request bytes and provider-reported input, output, thinking and total tokens when available. This uses response metadata and avoids a token-count API call on every request. [Gemini token counts](https://aistudio.google.com/docs/tokens)

### Quota-aware provider routing

Set `AI_PROVIDER=auto` and add server credentials for the providers you want to use. The default order is `gemini,groq,cloudflare,openrouter`. Set `AI_PROVIDER_ORDER` to change the order or restrict destinations. A single provider can also be selected explicitly. Continue using free-tier provider accounts if you want to avoid charges. Paid OpenAI is available only through explicit single-provider configuration. Mistral requires billing and is included only when you explicitly select it or add it to the order.

| Provider | How Copilot monitors capacity |
| --- | --- |
| Gemini | Observes quota responses and provider retry windows. Other applications using the same project also consume its allowance. [Gemini rate limits](https://aistudio.google.com/docs/rate-limits) |
| Groq | Reads remaining requests per day and tokens per minute from provider headers. The smaller unexpired fraction is used for routing. [Groq rate limits](https://console.groq.com/docs/rate-limits) |
| Cloudflare Workers AI | Estimates this process's Neuron usage from returned tokens for the default Llama model, against the 10,000-Neuron daily free allocation. The account dashboard shows actual consumption. Other models use observed throttling rather than this estimate. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| OpenRouter | Counts this process's attempts against a conservative 50-request allowance per 24-hour window. Accepts only `openrouter/free` or `:free` models and requests zero-price endpoints with data collection denied. The key API reports a dollar limit, which is separate from the free request allowance. [Free models](https://openrouter.ai/collections/free-models/) · [Key metadata](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key) |
| Mistral | Uses rate-limit responses and skips depleted capacity briefly. The free Studio plan does not include API access. [Mistral usage and limits](https://docs.mistral.ai/admin/billing-usage/usage-limits/) |

The router compares remaining fractions where measurements exist, preserves the configured order for ties and skips providers during cooldown. Automatic routing ranks Mistral behind the free-tier options even when you opt in. Unknown capacity is a routing preference rather than a reported balance. Observations and estimates are process-local and reset on restart. They omit other clients and can lag under concurrent requests. Provider limits and billing remain authoritative.

Each turn can try up to three routes on quota, service, or connection failures. If evidence is already available, a replacement provider receives it for answer synthesis. The application does not rerun the tools or send the old provider's conversation history. Configure only providers approved to process scoped Copilot prompts and aggregates.

Allow outbound HTTPS for the configured providers. Groq uses `api.groq.com`, OpenRouter uses `openrouter.ai`, Mistral uses `api.mistral.ai`, and Workers AI uses `api.cloudflare.com`. The Cloudflare token needs Workers AI inference access for the configured account.

A single application instance is the supported initial deployment. PostgreSQL serializes competing workspace mutations with a checked revision. Provider concurrency and HTTP throttling are process-local and require gateway-wide limits before scaling to multiple instances. Review the hosting provider's persistent storage and secret configuration. [Node PostgreSQL transactions](https://node-postgres.com/features/transactions) · [OpenAI Responses function calling](https://developers.openai.com/api/docs/guides/function-calling)

## Member accounts

`WORKSPACE_ACCOUNTS` is a server-only JSON array. Each entry has a unique `id`, a `workspace` slug, a supported `role`, a randomly generated hex `salt`, and a hex `passwordHash`. Generate the hash with Node's `scryptSync(password, salt, 64).toString('hex')`. Use a different random salt and a strong password per member. Members with the same workspace slug share authorized workspace records. Private preferences and conversations are keyed to the authenticated account. The current account configuration is checked on each authenticated request. Role switching is limited to demo sessions. Add an optional `displayName` for the member's sidebar profile button. Members without one see their role.

The system manages simulated records only. Venue occupancy, guardian consent and supervision require independent verification before using planning figures operationally.

## Deployment status

The local SQLite application and browser workflow were verified. This environment supplied no hosted database or deployment credentials, and Docker Desktop's daemon was unavailable. The supplied PostgreSQL deployment path requires a live environment for verification. A public evaluator URL has yet to be provisioned.
