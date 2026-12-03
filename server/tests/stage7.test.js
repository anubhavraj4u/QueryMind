// Stage 7 tests (the public-server features). Run with:   npm test
// Same TEST_DB_* variables as the earlier stages.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import pg from "pg";
import { app } from "../src/app.js";
import { isPrivateAddress, resolvePublicHost } from "../src/utils/hostGuard.js";
import { demoDatabase, maxIndexTables } from "../src/utils/settings.js";
import { validateConnectionRequest } from "../src/utils/validate.js";
import { sslOptions } from "../src/database/connection.js";
import { queryLimiter } from "../src/middleware/rateLimit.js";
import { IndexingService } from "../src/services/indexingService.js";
import { HttpError } from "../src/utils/errors.js";

const db = {
  host: process.env.TEST_DB_HOST ?? "localhost",
  port: Number(process.env.TEST_DB_PORT ?? 5432),
  database: process.env.TEST_DB_NAME ?? "postgres",
  username: process.env.TEST_DB_USER ?? "postgres",
  password: process.env.TEST_DB_PASSWORD ?? "",
};

let server;
let baseUrl;

async function post(path, body) {
  const response = await fetch(baseUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  const client = new pg.Client({
    host: db.host, port: db.port, database: db.database,
    user: db.username, password: db.password,
  });
  await client.connect();
  await client.query(`
    DROP TABLE IF EXISTS st7_a; DROP TABLE IF EXISTS st7_b;
    CREATE TABLE st7_a (id serial PRIMARY KEY);
    CREATE TABLE st7_b (id serial PRIMARY KEY);
  `);
  await client.end();

  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  const client = new pg.Client({
    host: db.host, port: db.port, database: db.database,
    user: db.username, password: db.password,
  });
  await client.connect();
  await client.query("DROP TABLE IF EXISTS st7_a; DROP TABLE IF EXISTS st7_b;");
  await client.end();
});

// ---------- private-address guard ----------

test("isPrivateAddress flags private, loopback and metadata addresses", () => {
  for (const ip of [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fe80::1",
    "fd00::1", "::ffff:10.0.0.5", "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPrivateAddress(ip), true, `${ip} should be private`);
  }
});

test("isPrivateAddress lets public addresses through", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isPrivateAddress(ip), false, `${ip} should be public`);
  }
});

test("resolvePublicHost refuses private IPs and localhost, accepts a public IP", async () => {
  await assert.rejects(() => resolvePublicHost("10.0.0.5"), (e) => e instanceof HttpError && e.status === 400);
  await assert.rejects(() => resolvePublicHost("169.254.169.254"), HttpError);
  await assert.rejects(() => resolvePublicHost("localhost"), HttpError);
  assert.equal(await resolvePublicHost("8.8.8.8"), "8.8.8.8");
});

test("with ALLOW_PRIVATE_HOSTS=false the API refuses private hosts with a clear message", async () => {
  process.env.ALLOW_PRIVATE_HOSTS = "false";

  try {
    for (const host of ["localhost", "127.0.0.1", "169.254.169.254", "192.168.0.10"]) {
      const result = await post("/database/connect", { ...db, host });
      assert.equal(result.status, 400, host);
      assert.match(result.body.detail, /private or internal/i, host);
    }
  } finally {
    delete process.env.ALLOW_PRIVATE_HOSTS;
  }
});

test("by default (your laptop) private hosts still work", async () => {
  const result = await post("/database/connect", db);
  assert.equal(result.status, 200);
});

// ---------- SSL options ----------

test("sslOptions", () => {
  assert.equal(sslOptions(false, "require", "db.example.com"), false);
  assert.equal(sslOptions(true, "disable", "db.example.com"), false);
  assert.deepEqual(sslOptions(true, "require", "db.example.com"), {
    rejectUnauthorized: true, servername: "db.example.com",
  });
  assert.deepEqual(sslOptions(true, "no-verify", "db.example.com"), {
    rejectUnauthorized: false, servername: "db.example.com",
  });
  // no servername for a raw IP
  assert.deepEqual(sslOptions(true, "require", "8.8.8.8"), { rejectUnauthorized: true });
});

// ---------- demo database ----------

test("demoDatabase parses DEMO_DATABASE_URL, including encoded characters", () => {
  process.env.DEMO_DATABASE_URL = "postgres://demo_user:p%40ss%2Fword@ep-x.neon.tech/northwind?sslmode=require";

  try {
    assert.deepEqual(demoDatabase(), {
      host: "ep-x.neon.tech", port: 5432, database: "northwind",
      username: "demo_user", password: "p@ss/word",
    });
  } finally {
    delete process.env.DEMO_DATABASE_URL;
  }

  assert.equal(demoDatabase(), null);
});

test("{demo:true} is replaced by the server's demo login and never echoed back", async () => {
  process.env.DEMO_DATABASE_URL =
    `postgres://${db.username}:${encodeURIComponent(db.password)}@${db.host}:${db.port}/${db.database}`;

  try {
    const available = await (await fetch(baseUrl + "/database/demo")).json();
    assert.deepEqual(available, { available: true, name: db.database });

    const connect = await post("/database/connect", { demo: true });
    assert.equal(connect.status, 200);
    assert.ok(!JSON.stringify(connect.body).includes(db.password) || db.password === "");

    const schema = await post("/database/schema", { demo: true });
    assert.equal(schema.status, 200);
    assert.ok("st7_a" in schema.body.data);
  } finally {
    delete process.env.DEMO_DATABASE_URL;
  }
});

test("demo is reported unavailable and refused when not configured", async () => {
  const available = await (await fetch(baseUrl + "/database/demo")).json();
  assert.deepEqual(available, { available: false, name: null });

  const connect = await post("/database/connect", { demo: true });
  assert.equal(connect.status, 422);
  assert.throws(() => validateConnectionRequest({ demo: true }), HttpError);
});

// ---------- rate limit ----------

test("queryLimiter allows 20 requests a minute, then answers 429 with { detail }", async () => {
  const mini = express();
  mini.use(queryLimiter());
  mini.get("/", (req, res) => res.json({ ok: true }));
  const miniServer = mini.listen(0);
  const url = `http://127.0.0.1:${miniServer.address().port}/`;

  try {
    for (let i = 0; i < 20; i++) {
      assert.equal((await fetch(url)).status, 200);
    }

    const blocked = await fetch(url);
    assert.equal(blocked.status, 429);
    assert.match((await blocked.json()).detail, /too many/i);
  } finally {
    miniServer.close();
  }
});

// ---------- table cap ----------

test("MAX_INDEX_TABLES stops indexing before Gemini is called", async () => {
  process.env.MAX_INDEX_TABLES = "1";

  try {
    assert.equal(maxIndexTables(), 1);

    await assert.rejects(
      () => new IndexingService().buildIndex(db),
      (error) => error instanceof HttpError && error.status === 422 && /up to 1 tables/.test(error.detail)
    );
  } finally {
    delete process.env.MAX_INDEX_TABLES;
  }

  assert.equal(maxIndexTables(), 0);
});
