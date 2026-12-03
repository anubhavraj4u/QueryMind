// Python original: app/database/connection.py
//
// The lowest layer: talks to PostgreSQL. We use the "pg" library, which is
// Node's equivalent of Python's psycopg.
//
// Big difference from Python: database calls are ASYNC. They take time, so
// they return a "promise". Putting `await` in front means "pause this
// function here until the database answers". A function that uses `await`
// must be declared `async`.
import net from "node:net";
import dns from "node:dns/promises";
import pg from "pg";
import { allowPrivateHosts, dbSslMode } from "../utils/settings.js";
import { isPrivateAddress, resolvePublicHost } from "../utils/hostGuard.js";

const { Client } = pg;

// Python:  psycopg.connect(host=..., port=..., dbname=..., user=..., password=...)
//
// Stage 7 adds two things here, because this is the ONE place every connection
// to a user's database is made:
//   1. On the public server, refuse private/internal addresses (hostGuard.js).
//   2. Use SSL when the database is on the public internet (hosted databases
//      such as Neon or Render require it).
export async function createConnection(request) {
  let host = request.host;
  let useSsl;

  if (!allowPrivateHosts()) {
    // Public server: resolve once, check it, and connect to that exact IP address.
    host = await resolvePublicHost(request.host);
    useSsl = true; // anything that got past the guard is on the public internet
  } else {
    // Your laptop: private hosts are fine (no SSL needed for them);
    // a database on the public internet gets SSL.
    const ip = net.isIP(host) ? host : await safeLookup(host);
    useSsl = ip !== null && !isPrivateAddress(ip);
  }

  const client = new Client({
    host,
    port: request.port,
    database: request.database,
    user: request.username,
    password: request.password,
    connectionTimeoutMillis: 10000, // give up after 10 seconds
    ssl: sslOptions(useSsl, dbSslMode(), request.host),
  });

  // Without this, an error on an idle connection would crash the whole server.
  client.on("error", () => {});

  await client.connect();
  return client;
}

// The "ssl" setting for pg. false = plain connection.
export function sslOptions(useSsl, mode, hostname) {
  if (!useSsl || mode === "disable") {
    return false;
  }

  return {
    rejectUnauthorized: mode === "require",
    // We may connect to an IP address, but the certificate is issued for the
    // host NAME, so tell TLS which name to check (not valid for raw IPs).
    ...(net.isIP(hostname) ? {} : { servername: hostname }),
  };
}

async function safeLookup(host) {
  try {
    return (await dns.lookup(host)).address;
  } catch {
    return null;
  }
}

// Python: get_tables(connection)   (it was never used, but it is kept for parity)
export async function getTables(connection) {
  const result = await connection.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `);

  // result.rows is an array of objects like { table_name: "customers" }.
  // In Python the rows were tuples (row[0]); here they are already named.
  // .map(...) is the same idea as a Python list comprehension.
  return result.rows.map((row) => row.table_name);
}

// Result shape: { customers: [ {name: "country", type: "text"}, ... ], ... }
export async function getColumns(connection) {
  const result = await connection.query(`
    SELECT
      table_name,
      column_name,
      data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
  `);

  const columns = {};

  for (const row of result.rows) {
    // Python:  if table_name not in columns: columns[table_name] = []
    if (!columns[row.table_name]) {
      columns[row.table_name] = [];
    }

    columns[row.table_name].push({
      name: row.column_name,
      type: row.data_type,
    });
  }

  return columns;
}

// Result shape: { customers: ["customer_id"], order_details: ["order_id", "product_id"] }
export async function getPrimaryKeys(connection) {
  const result = await connection.query(`
    SELECT
      tc.table_name,
      kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = 'public'
    ORDER BY tc.table_name
  `);

  const primaryKeys = {};

  for (const row of result.rows) {
    if (!primaryKeys[row.table_name]) {
      primaryKeys[row.table_name] = [];
    }

    primaryKeys[row.table_name].push(row.column_name);
  }

  return primaryKeys;
}

// Result shape:
// { orders: [ { column: "customer_id", references: { table: "customers", column: "customer_id" } } ] }
export async function getForeignKeys(connection) {
  const result = await connection.query(`
    SELECT
      tc.table_name,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
    ORDER BY tc.table_name
  `);

  const foreignKeys = {};

  for (const row of result.rows) {
    if (!foreignKeys[row.table_name]) {
      foreignKeys[row.table_name] = [];
    }

    foreignKeys[row.table_name].push({
      column: row.column_name,
      references: {
        table: row.foreign_table_name,
        column: row.foreign_column_name,
      },
    });
  }

  return foreignKeys;
}
