<p align="center">
  <img src="client/public/dbsynaptix-logo.png" alt="DBSynaptix" width="380" />
</p>

<p align="center"><strong>Giving Data a Brain.</strong></p>

<p align="center">
  <a href="https://github.com/anubhavraj4u/dbsynaptix-ern/actions/workflows/ci.yml"><img src="https://github.com/anubhavraj4u/dbsynaptix-ern/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
</p>

<p align="center">
  <a href="https://YOUR-SITE.onrender.com"><strong>Live demo</strong></a>
  &nbsp;•&nbsp;
  <a href="https://YOUR-API.onrender.com/health"><strong>API health</strong></a>
  &nbsp;•&nbsp;
  <a href="docs/DEPLOYMENT.md"><strong>Deploy your own</strong></a>
</p>

<p align="center">
  Ask a PostgreSQL database questions in plain English. DBSynaptix finds the relevant tables,
  has Gemini write a safe <code>SELECT</code>, runs it read-only, and shows the rows together with
  latency and token counts.
</p>

<p align="center">
  <img src="docs/images/landing.png" alt="DBSynaptix landing page" width="880" />
</p>

---

## What it does

Sending a whole database schema to an LLM for every question is slow, costly and noisy.
DBSynaptix does the expensive understanding **once** and keeps a persistent semantic index.
At question time it retrieves only the tables that matter, adds the tables they join to,
and gives Gemini that small, focused context.

1. **Index (once per database).** Read tables, columns, primary keys and foreign keys. Ask Gemini to describe every table. Turn each table into a text document, embed it, and save the index in PostgreSQL.
2. **Ask (every question).** Retrieve the best tables with keyword and semantic scoring, expand through foreign keys, build a prompt, generate SQL, validate it, run it, and repair it once if PostgreSQL rejects it.

This repository is the **ERN version** (**E**xpress, **R**eact, **N**ode, with **P**ostgreSQL) of the original
[DBSynaptix](https://github.com/Yashasvi-14/DBSynaptix), which was written with Python/FastAPI and Next.js.
The pipeline and the API are the same. The backend, the frontend build and the storage of the index were rewritten.

<p align="center">
  <img src="docs/images/workspace.png" alt="DBSynaptix workspace with the Northwind schema" width="880" />
</p>

## Architecture

```mermaid
flowchart LR
    U["Browser"] -->|"loads the app"| W["React app<br/>static site"]
    U -->|"JSON over HTTPS"| A["Express API<br/>Node.js"]
    A -->|"saved indexes"| D1[("App database<br/>PostgreSQL")]
    A -->|"read-only SELECT"| D2[("Your database<br/>any PostgreSQL")]
    A -->|"descriptions, embeddings, SQL"| G["Gemini API"]
```

The API holds no state of its own. Indexes live in the `db_indexes` table of the app database, so they survive restarts and redeploys.
The database you ask questions about is never written to.

### Indexing pipeline

```mermaid
flowchart TD
    S["Your PostgreSQL database"] --> X["Extract schema<br/>tables, columns, PKs, FKs"]
    X --> K["Gemini describes each table<br/>summary, business terms, sample questions"]
    K --> D["Build one retrieval document per table"]
    D --> E["Gemini embeddings"]
    E --> I[("db_indexes table")]
```

### Query pipeline

```mermaid
flowchart TD
    Q["Natural-language question"] --> P["Preprocess<br/>normalise, singularise, keywords"]
    P --> R["Hybrid retrieval<br/>40% keyword + 60% semantic"]
    R --> C["Expand through foreign keys<br/>top 3 tables, depth 1"]
    C --> B["Build prompt from the focused context"]
    B --> G["Gemini writes SQL"]
    G --> V["Validate<br/>one SELECT, no write keywords"]
    V --> X["Run in a read-only transaction"]
    X -->|"success"| O["Rows + timings + token counts"]
    X -->|"PostgreSQL error"| F["Ask Gemini to repair the SQL<br/>(one attempt)"]
    F --> V2["Validate and run again"]
    V2 --> O
```

## Safety

| Layer | What it does |
|-------|--------------|
| SQL validator | Accepts only one `SELECT` or `WITH` statement. Rejects `DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `TRUNCATE`, `CREATE`, `GRANT`, `REVOKE` as whole words, ignoring text inside quotes and comments. |
| Read-only execution | Every query runs inside `BEGIN READ ONLY` with a 15 second timeout, and at most 1000 rows are returned. Even SQL that slipped past the validator cannot change data. |
| Credentials | The server does not store database logins. The browser keeps them in `sessionStorage` for the tab and sends them with each request. Use HTTPS in production, and prefer a read-only database user. |
| Private addresses | On a public server (`ALLOW_PRIVATE_HOSTS=false`) the API refuses `localhost`, `10.x`, `192.168.x`, link-local and cloud-metadata addresses. It resolves the name once, checks the address and connects to that exact IP. |
| Rate limits | With `RATE_LIMITS=on`, each visitor gets 20 questions a minute and 6 indexing requests per 15 minutes. `MAX_INDEX_TABLES` caps the size of a database that can be indexed. |
| SSL | Databases on public addresses are reached over SSL, with the certificate checked by default (`DB_SSL`). |

## Tech stack

| Part | Technology |
|------|------------|
| Frontend | React 19, Vite, TypeScript, React Router, Tailwind CSS v4 |
| Backend | Node.js 22, Express 5, `pg`, `@google/genai` |
| Database | PostgreSQL (index storage and the databases you query) |
| AI | Gemini: `gemini-embedding-2` for embeddings, `gemini-3.1-flash-lite` for descriptions and SQL |
| Tests | `node:test`, with Gemini replaced by fakes so tests need no API key |
| Delivery | Docker, Docker Compose, GitHub Actions, Render, Neon |

## Quick start

You need Node.js 22, a PostgreSQL database for the app's own data, and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
# terminal 1: API on http://localhost:8000
cd server
npm install
cp .env.example .env     # then fill in GEMINI_API_KEY and APP_DATABASE_URL
npm run dev

# terminal 2: website on http://localhost:5173
cd client
npm install
cp .env.example .env
npm run dev
```

Create the empty app database first (`createdb dbsynaptix`). The `db_indexes` table is created automatically.
Open http://localhost:5173, choose **Connect database**, and enter the login of any PostgreSQL database.

### With Docker

```bash
cp .env.example .env     # set POSTGRES_PASSWORD and GEMINI_API_KEY
docker compose up --build
```

Website on http://localhost:5173, API on http://localhost:8000.
To query a database on your own computer, use `host.docker.internal` as the host.

### Try the sample database

```bash
createdb northwind
cd server
npm run demo:load -- "postgres://user:password@localhost:5432/northwind"
```

This loads the Northwind sample (14 tables, about 800 orders) used by the benchmark.

## Configuration

All settings are environment variables. `server/.env.example` has the full list with comments.

| Variable | Where | Meaning |
|----------|-------|---------|
| `GEMINI_API_KEY` | server | Gemini key |
| `APP_DATABASE_URL` | server | PostgreSQL that stores the semantic indexes |
| `FRONTEND_URL` | server | Website address allowed by CORS (localhost:5173 is always allowed) |
| `PORT` | server | API port, default 8000 |
| `DEMO_DATABASE_URL` | server | Optional. Turns on the "Try the demo database" button |
| `ALLOW_PRIVATE_HOSTS` | server | `false` on a public server |
| `RATE_LIMITS`, `TRUST_PROXY` | server | Per-visitor limits, and how many proxies to trust for the visitor's IP |
| `MAX_INDEX_TABLES` | server | Largest database that may be indexed |
| `DB_SSL` | server | `require` (default), `no-verify` or `disable` for public databases |
| `VITE_API_URL` | client | API address, read when the website is built |

## API

Errors are always `{ "detail": "..." }` with status 400, 404, 408, 422 or 429. Every database request body is
`{ "host", "port", "database", "username", "password" }`.

| Method and path | Purpose |
|-----------------|---------|
| `GET /health` | `{ "status": "healthy" }` |
| `GET /database/demo` | `{ "available": true, "name": "northwind" }` when a demo database is configured |
| `POST /database/connect` | Check that the login works |
| `POST /database/schema` | Tables, columns, primary keys, foreign keys |
| `POST /database/index` | Build the semantic index (reused if it already exists) |
| `POST /query` | Body `{ "question": "...", "database": { ... } }` |

`POST /query` answers with the generated SQL, the rows, and observability data:

```json
{
  "question": "Show the top 5 products by unit price",
  "sql": "SELECT product_name, unit_price FROM products ORDER BY unit_price DESC LIMIT 5;",
  "results": [{ "product_name": "Côte de Blaye", "unit_price": 263.5 }],
  "repair_attempted": false,
  "repair_successful": false,
  "prompt_tokens": 1234,
  "completion_tokens": 40,
  "total_tokens": 1274,
  "timings": { "retrieval_ms": 120.5, "context_ms": 0.2, "generation_ms": 480.1, "execution_ms": 6.3, "total_ms": 607.1 }
}
```

(The values above are an illustration of the shape.)

## Evaluation

The repository includes the same retrieval benchmark as the original: **20 questions on the 14-table Northwind schema**
(5 easy, 5 medium, 5 hard, 5 complex, in `server/evaluation/questions.json`).

The table shows the results measured on the **original Python implementation**
(`server/evaluation/baseline-python/`), which the Node port is meant to match.

| Metric | Result |
|--------|-------:|
| Retrieval recall@3 | 85.92% |
| Context recall | 97.33% |
| Context precision | 36.63% |
| Share of the schema sent to the LLM | 46.43% |
| Perfect retrieval / perfect context cases | 13 / 20 and 18 / 20 |

| Difficulty | Retrieval recall@3 | Context recall |
|------------|-------------------:|---------------:|
| Easy | 100% | 100% |
| Medium | 100% | 100% |
| Hard | 73.33% | 93.33% |
| Complex | 70.33% | 96.00% |

These measure schema retrieval and context building, not SQL correctness.
To reproduce them with the Node port, put the Northwind login in `server/.env` (both the `DB_*` and the `BENCHMARK_DB_*` values), then run (needs your Gemini key):

```bash
cd server
npm run index:build         # indexes the database named in DB_*
npm run eval:retrieval      # scores retrieval for the 20 questions, writes evaluation/results.json
npm run eval:summary        # averages them into evaluation/summary.json
npm run eval:e2e            # runs the full pipeline on the 20 questions and checks results where a ground-truth query exists
```

## Tests

```bash
cd server
TEST_DB_PASSWORD=yourpassword npm test        # PowerShell: $env:TEST_DB_PASSWORD="yourpassword"; npm test
```

The tests need a PostgreSQL server (they create and remove a few `st_*` tables) but no Gemini key.
Optional: `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_NAME`, `TEST_DB_USER`.
GitHub Actions runs them, builds the client, and builds both Docker images on every push.

## Deployment

Free setup on Render (API and website) and Neon (PostgreSQL): see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
`render.yaml` describes both services. The free API sleeps after 15 minutes without visitors, so the first visit can take about a minute.

## Project structure

```
client/                      React app (Vite)
  src/pages/                 LandingPage, ConnectPage, WorkspacePage, BenchmarksPage
  src/api.ts                 API address (VITE_API_URL)
  Dockerfile, nginx.conf     static build served by nginx
server/                      Express API
  src/app.js                 app, CORS, rate limits, error handler
  src/routes/                /database/* and /query
  src/services/              DatabaseService, IndexingService, TextToSqlService
  src/ai/                    Gemini provider, preprocessing, similarity, retrieval
  src/knowledge/             table descriptions from Gemini
  src/indexing/              documents, embeddings, index store (PostgreSQL)
  src/context/               foreign-key expansion
  src/sql/                   prompt builder, validator, executor, repair
  src/database/              connection (SSL, address guard) and schema reading
  src/utils/                 validation, errors, settings, host guard
  evaluation/, benchmark/    benchmark questions, evaluators, Northwind data
  tests/                     node:test suites, one file per stage
docs/DEPLOYMENT.md           Render + Neon guide
docker-compose.yml           whole app in containers
render.yaml                  Render Blueprint
.github/workflows/ci.yml     tests and builds
```

## From Python to Node

| Python (original) | Node (this repo) |
|-------------------|------------------|
| `app/main.py` | `server/src/app.js`, `server/src/index.js` |
| `app/config.py` | `server/src/config.js` |
| `app/schemas/*.py` (pydantic) | `server/src/utils/validate.js`, `apiResponse.js` |
| `app/database/*.py` | `server/src/database/` |
| `app/services/*.py` | `server/src/services/` |
| `app/routers/*.py` | `server/src/routes/` |
| `app/ai/*.py` | `server/src/ai/` |
| `app/knowledge/*.py`, `app/indexing/*.py` | `server/src/knowledge/`, `server/src/indexing/` |
| `app/context/`, `app/sql/` | `server/src/context/`, `server/src/sql/` |
| `evaluation/`, `benchmark/` | `server/evaluation/`, `server/benchmark/` |
| Next.js `frontend/app/*/page.tsx` | `client/src/pages/*.tsx`, routes in `client/src/App.tsx` |

Every Node file starts with a comment naming the Python file it replaces. Changes beyond a straight port:

- The index lives in a PostgreSQL table (`db_indexes`), not a JSON file, so it survives redeploys.
- Each index is keyed by host, port and database name, so two servers with a database of the same name no longer share an index.
- Queries run in a read-only transaction with a timeout and a row cap, and the validator matches whole words only.
- Public-server protections: address guard, rate limits, table cap, SSL.
- A built-in demo database whose password stays on the server.

## Build log

The project was built in stages. Each stage is one commit and one git tag.

| Tag | What it adds |
|-----|--------------|
| `stage-0` | Repository structure |
| `stage-1` | Express server, Postgres connection, schema reading |
| `stage-2` | Gemini provider, indexing pipeline, index stored in PostgreSQL |
| `stage-3` | Retrieval, query pipeline with validation, read-only execution and repair |
| `stage-4` | Evaluation and benchmark scripts |
| `stage-5` | React frontend with Vite |
| `stage-6` | Docker Compose and GitHub Actions |
| `stage-7` | Render and Neon deployment, demo database, public-server safety |
| `stage-8` | This README |

## License

MIT, see [LICENSE](LICENSE).
