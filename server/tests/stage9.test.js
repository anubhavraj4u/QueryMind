// Stage 9: the Gemini retry helper (no network, no API key needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { retryTransient } from "../src/ai/provider.js";

const noWait = { sleep: async () => {} };
const apiError = (status) => Object.assign(new Error("api error"), { status });

test("retryTransient: succeeds after two 503 errors", async () => {
  let calls = 0;
  const result = await retryTransient(async () => {
    calls++;
    if (calls < 3) throw apiError(503);
    return "ok";
  }, noWait);
  assert.equal(result, "ok");
  assert.equal(calls, 3);
});

test("retryTransient: gives up after 5 attempts and throws the last error", async () => {
  let calls = 0;
  await assert.rejects(
    retryTransient(async () => {
      calls++;
      throw apiError(503);
    }, noWait),
    (err) => err.status === 503,
  );
  assert.equal(calls, 5);
});

test("retryTransient: does not retry permanent errors (bad key, bad request)", async () => {
  for (const status of [400, 401, 403, 404]) {
    let calls = 0;
    await assert.rejects(
      retryTransient(async () => {
        calls++;
        throw apiError(status);
      }, noWait),
    );
    assert.equal(calls, 1, `status ${status} must not be retried`);
  }
});

test("retryTransient: waits longer each time", async () => {
  const waits = [];
  let calls = 0;
  await retryTransient(
    async () => {
      calls++;
      if (calls < 4) throw apiError(429);
      return "ok";
    },
    { sleep: async (ms) => waits.push(ms) },
  );
  assert.equal(waits.length, 3);
  assert.ok(waits[0] < waits[1] && waits[1] < waits[2]);
});
