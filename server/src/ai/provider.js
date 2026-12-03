// Python original: app/ai/provider.py
//
// The ONLY file that talks to Gemini. Change the model or the vendor here and
// nothing else needs to change.
import { GoogleGenAI } from "@google/genai";
import { GEMINI_API_KEY } from "../config.js";
import { HttpError } from "../utils/errors.js";

// Google sometimes answers 503 ("high demand") or 429 (rate limit) for a moment.
// Indexing a database makes dozens of calls, so one hiccup must not fail the
// whole job: wait a little and try again. Other errors (bad key, bad request)
// are NOT retried, because trying again cannot fix them.
const TRANSIENT_STATUS = new Set([429, 500, 502, 503, 504]);

export async function retryTransient(
  fn,
  { attempts = 5, baseMs = 1500, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {},
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= attempts || !TRANSIENT_STATUS.has(err?.status)) throw err;
      // 1.5 s, 3 s, 6 s, 12 s (+ a little random jitter)
      await sleep(baseMs * 2 ** (attempt - 1) + Math.random() * 500);
    }
  }
}

export class AIProvider {
  // Python created the client in __init__. Here the client is created the
  // first time it is needed ("lazy"), so the server can start and the tests
  // can run even when no API key is set.
  get client() {
    if (!this._client) {
      if (!GEMINI_API_KEY) {
        throw new HttpError(500, "GEMINI_API_KEY is not set. Add it to your .env file.");
      }
      this._client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    }

    return this._client;
  }

  // Text -> list of numbers that capture its meaning.
  async generateEmbedding(text) {
    const response = await retryTransient(() =>
      this.client.models.embedContent({
        model: "gemini-embedding-2",
        contents: text,
      }),
    );

    return response.embeddings[0].values;
  }

  // Prompt -> text answer (just the string).
  async generateText(prompt) {
    const response = await retryTransient(() =>
      this.client.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: prompt,
      }),
    );

    return response.text;
  }

  // Prompt -> full response object, so the caller can read token counts.
  // Python read response.usage_metadata.prompt_token_count; the JS SDK names
  // them response.usageMetadata.promptTokenCount (camelCase).
  async generateTextWithMetadata(prompt) {
    return retryTransient(() =>
      this.client.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: prompt,
      }),
    );
  }
}
