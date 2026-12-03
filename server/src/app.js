// Python original: app/main.py
//
// Builds the Express app but does NOT start listening. Keeping this separate
// from index.js lets the tests use the app without opening a real port.
import express from "express";
import cors from "cors";
import { FRONTEND_URL } from "./config.js";
import { databaseRouter } from "./routes/database.js";
import { queryRouter } from "./routes/query.js";
import { HttpError } from "./utils/errors.js";
import { rateLimitsEnabled } from "./utils/settings.js";
import { generalLimiter, indexLimiter, queryLimiter } from "./middleware/rateLimit.js";

export const app = express();

// On Render (and most hosts) a proxy sits in front of the app. Without this,
// every visitor would look like the same IP address and share one rate limit.
// TRUST_PROXY=1 means "believe the first proxy's X-Forwarded-For header".
if (process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
}

// CORS: let the React app (port 5173 with Vite) call this API (port 8000).
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      ...(FRONTEND_URL ? [FRONTEND_URL] : []),
    ],
    credentials: true,
  })
);

// Reads the JSON body of requests and puts it on req.body.
// FastAPI did this for you automatically.
app.use(express.json());

// Rate limits only on the public server (RATE_LIMITS=on).
// Order matters: the specific paths come before the general one.
if (rateLimitsEnabled()) {
  app.use("/query", queryLimiter());
  app.use("/database/index", indexLimiter());
  app.use("/database", generalLimiter());
}

// Python: app.include_router(database_router)
app.use("/database", databaseRouter);
app.use("/query", queryRouter);

app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Error handler: Express recognises it by its FOUR parameters.
// Any error thrown in a route ends up here (Express 5 catches errors from
// async routes automatically).
app.use((error, req, res, next) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ detail: error.detail });
  }

  // express.json() throws this when the body is not valid JSON.
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ detail: "Request body is not valid JSON." });
  }

  console.error(error);
  res.status(500).json({ detail: "Internal server error." });
});
