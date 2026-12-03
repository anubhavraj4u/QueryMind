# Deploying QueryMind

Result: a public website, an API, and a database, all on free plans.

| Part | Where | Why there |
|------|-------|-----------|
| PostgreSQL (the app's own database and the demo database) | **Neon** | The free plan does not expire. Render's free Postgres is deleted after 30 days. |
| Express API | **Render** web service | Free, deploys from GitHub |
| React website | **Render** static site | Free, always on |

```
Browser --> Render static site (React)
   |
   +------> Render web service (Express) --> Neon: "querymind" database (saved indexes)
                         |                \-> Neon: "northwind" database (the demo)
                         +-----------------> Gemini API
```

Things to know before you start:
- **The API sleeps after 15 minutes without visitors.** The next visit waits about a minute while it wakes up. The Neon database also sleeps and wakes within a second.
- **Gemini is the part that can cost money.** The API limits each visitor to 20 questions a minute and 6 indexing requests per 15 minutes, and refuses to index databases with more than 40 tables.
- **Nothing here needs a credit card** on the free plans (check each site when you sign up, plans change).

## Step 1: Gemini API key

1. Go to https://aistudio.google.com/apikey and create a key.
2. Keep it somewhere safe. It goes into Render in Step 4. Never put it in the repository.

## Step 2: Two databases on Neon

1. Sign up at https://neon.com and create a project (any name, pick the region closest to you).
2. In the project, open **Databases** and create two databases: `querymind` and `northwind`.
3. For each one, click **Connect**, choose that database, and copy the connection string. It looks like
   `postgres://user:password@ep-something.region.aws.neon.tech/northwind?sslmode=require`.
   If the string ends with `&channel_binding=require`, delete that part.
4. Fill the demo database from your computer (in the `server` folder, after `npm install`). Use the **northwind** connection string, in quotes:

   ```
   npm run demo:load -- "postgres://user:password@ep-something.region.aws.neon.tech/northwind?sslmode=require"
   ```

   It should end with `Done. 14 tables, 830 orders.`

## Step 3: Make sure everything is on GitHub

`render.yaml` must be on the `main` branch of your repository.

## Step 4: Render

1. Sign up at https://render.com with your GitHub account.
2. **New > Blueprint**, pick your `querymind` repository. Render reads `render.yaml` and shows two services.
3. Render asks for the values marked secret:

   | Name | Value |
   |------|-------|
   | `APP_DATABASE_URL` | Neon string of the **querymind** database |
   | `DEMO_DATABASE_URL` | Neon string of the **northwind** database |
   | `GEMINI_API_KEY` | your key from Step 1 |
   | `FRONTEND_URL` | `https://querymind-web.onrender.com` |
   | `VITE_API_URL` | `https://querymind-api.onrender.com` |

   The last two are the addresses Render gives the services: `https://<service name>.onrender.com`.
   If a name is already taken, Render adds letters to it. In that case, deploy once, look at the real
   addresses in the dashboard, and correct both values (**Environment** tab of each service),
   then redeploy. No trailing slash on either value.
4. Wait for both deploys to finish (a few minutes).
5. Check the API service's **Environment** tab. If `APP_DATABASE_URL`, `DEMO_DATABASE_URL`,
   `GEMINI_API_KEY` and `FRONTEND_URL` are missing (Render only asks for secrets when a Blueprint is
   first created, not on a later sync), add them there and save.

**Region.** `render.yaml` puts the API in `oregon` on purpose. Gemini refuses requests from some
regions (for example Singapore) with "User location is not supported for the API use". The Neon
databases can stay wherever you like; only the API needs a supported region.

## Step 5: Check it

1. Open `https://<your api>.onrender.com/health`. You should see `{"status":"healthy"}`. (If it is slow the first time, it was asleep.)
2. Open your website, go to **Connect**. You should see **Try the demo database**. Click it. The first time it builds the index, which takes about a minute.
3. Ask: "Show the top 5 products by unit price".

From now on, every push to `main` redeploys automatically.

## When something goes wrong

| What you see | Cause and fix |
|--------------|---------------|
| Browser console: "blocked by CORS policy" | `FRONTEND_URL` on the API does not exactly match the website address. Fix it (no trailing slash) and let the API redeploy. |
| Website calls `localhost:8000` | `VITE_API_URL` was empty when the site was built. Set it, then **Manual Deploy > Clear build cache & deploy** on the website. |
| Page not found when refreshing `/workspace` | The rewrite rule is missing. Check the `routes` part of `render.yaml`. |
| No demo button | `DEMO_DATABASE_URL` is not set, or the API is still asleep. Reload after a minute. |
| "Connecting to private or internal addresses is not allowed" | Expected for `localhost`, `10.x`, `192.168.x` and similar. The public server can only reach databases that are on the internet. |
| "Unable to connect to database" for a hosted database | Wrong details, or the database does not use SSL. For self-signed certificates set `DB_SSL=no-verify` on the API. |
| "Too many questions" (429) | The rate limit. Wait a minute. |
| Index fails with a Gemini error | Wrong or missing `GEMINI_API_KEY`, or the free quota for the day is used up. |
| Log says "User location is not supported" | The API runs in a region Gemini does not serve. Use `region: oregon` in `render.yaml` (a service's region cannot be changed, so delete and recreate it). |
| Log says 503 "high demand" | Google is briefly overloaded. The server retries a few times by itself; if it still fails, click the button again a minute later. |

## Updating

Push to `main` and Render redeploys. To change a setting, edit it in the Render dashboard (**Environment**).
