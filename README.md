# DBSynaptix, ERN version (Express + React + Node + PostgreSQL)

Migration is done in stages. Each stage ports part of the Python backend.

| Stage | What gets built | Status |
|-------|-----------------|--------|
| 0 | Repository structure | done |
| 1 | Express server, config, validation, Postgres connection, schema reading, `/health`, `/database/connect`, `/database/schema` | done |
| 2 | Gemini provider, knowledge builder, documents, embeddings, index stored in Postgres, `/database/index` | done |
| 3 | Retrieval, context builder, prompt builder, SQL validator, executor, repair, `/query` | done |
| 4 | Evaluation and benchmark scripts | done |
| 5 | React (Vite) frontend in `client/` | done |
| 6 | Docker Compose and GitHub Actions | done |
| 7 | Deployment: Render + Neon, demo database, safety limits | done |
| 8 | Final README with architecture diagram and live link | next |

## Run the whole app locally

Two terminals.

```
# terminal 1: API on http://localhost:8000
cd server
npm install
cp .env.example .env      # Windows PowerShell: copy .env.example .env  (then fill in GEMINI_API_KEY and APP_DATABASE_URL)
npm run dev

# terminal 2: React app on http://localhost:5173
cd client
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173, click Connect Database, enter the details of the PostgreSQL database you want to ask questions about.

## Run everything with Docker

Needs Docker Desktop (or Docker Engine with the compose plugin).

```
cp .env.example .env      # Windows PowerShell: copy .env.example .env
# edit .env: choose POSTGRES_PASSWORD and paste your GEMINI_API_KEY
docker compose up --build
```

- React site: http://localhost:5173
- API health check: http://localhost:8000/health
- The semantic index is stored in the `db` container's volume, so it survives `docker compose down` (use `docker compose down -v` to wipe it).
- To ask questions about a database running on your own computer, enter `host.docker.internal` as the host on the Connect page (not `localhost`, which would mean the container itself).

## Deploy it

Free setup on Render (API and website) and Neon (PostgreSQL). Step by step: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Settings that make the public server safe (all off by default on your laptop): `ALLOW_PRIVATE_HOSTS=false` refuses private/internal database addresses, `RATE_LIMITS=on` limits each visitor, `MAX_INDEX_TABLES` caps indexing cost. They are described in `server/.env.example`.

## Continuous integration

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests: server tests against a real PostgreSQL, client type-check and build, then a build of both Docker images.

## Run Stage 1

```
cd server
npm install
cp .env.example .env      # on Windows: copy .env.example .env
npm run dev               # http://localhost:8000/health
```

## Run the tests

They need a PostgreSQL server and create two tiny temporary tables.

```
# macOS/Linux
TEST_DB_PASSWORD=yourpassword npm test
# Windows PowerShell
$env:TEST_DB_PASSWORD="yourpassword"; npm test
```
Optional: TEST_DB_HOST, TEST_DB_PORT, TEST_DB_NAME, TEST_DB_USER.

## Python to Node file map (Stage 1)

| Python | Node |
|--------|------|
| `app/main.py` | `src/app.js` (the app) and `src/index.js` (starts the server) |
| `app/config.py` | `src/config.js` |
| `app/schemas/database.py` (pydantic) | `src/utils/validate.js` |
| `app/schemas/response.py` | `src/utils/apiResponse.js` |
| `HTTPException` | `src/utils/errors.js` |
| `app/database/connection.py` | `src/database/connection.js` |
| `app/database/schema_builder.py` | `src/database/schemaBuilder.js` |
| `app/services/database_service.py` | `src/services/databaseService.js` |
| `app/routers/database.py` | `src/routes/database.js` |
