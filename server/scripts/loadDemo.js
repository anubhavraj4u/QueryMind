// New in Stage 7 (no Python original).
//
// Loads the Northwind sample database into a PostgreSQL database, so you can
// use it as the public demo.
//
// Run:  npm run demo:load -- "postgres://user:password@host:5432/dbname"
// (the quotes matter: the URL contains characters your terminal would otherwise read)
import { readFile } from "node:fs/promises";
import pg from "pg";

const url = process.argv[2];

if (!url) {
  console.error('Usage: npm run demo:load -- "postgres://user:password@host:5432/dbname"');
  process.exit(1);
}

const sqlPath = new URL("../benchmark/datasets/northwind/northwind.sql", import.meta.url);

async function main() {
  const sql = await readFile(sqlPath, "utf8");
  const client = new pg.Client({ connectionString: url });

  await client.connect();
  console.log("Connected. Loading Northwind (this takes a few seconds)...");

  // The file holds many statements. Sent without parameters, Postgres runs them all.
  await client.query(sql);

  const { rows } = await client.query(`
    SELECT count(*)::int AS tables
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `);
  const orders = await client.query("SELECT count(*)::int AS n FROM orders");

  console.log(`Done. ${rows[0].tables} tables, ${orders.rows[0].n} orders.`);
  await client.end();
}

main().catch((error) => {
  console.error("Failed:", error.message);
  process.exit(1);
});
