// New in Stage 7. Limits how often one visitor (one IP address) can call the API.
//
// Why: /query and /database/index call Gemini, which costs money and has a daily
// quota. Without limits one script could use up everything.
import { rateLimit } from "express-rate-limit";

function limiter(windowMinutes, max, message) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: "draft-7", // sends RateLimit-* headers
    legacyHeaders: false,
    // Same error shape as every other error: { detail: "..." }
    handler: (req, res) => res.status(429).json({ detail: message }),
  });
}

export const queryLimiter = () =>
  limiter(1, 20, "Too many questions. Please wait a minute and try again.");

export const indexLimiter = () =>
  limiter(15, 6, "Too many indexing requests. Please try again in a few minutes.");

export const generalLimiter = () =>
  limiter(1, 120, "Too many requests. Please slow down.");
