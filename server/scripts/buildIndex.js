// Python original: tests/build_northwind_index.py
//
// Builds the semantic index for the database named in your .env (DB_* values)
// without using the website. Handy before running the evaluation scripts.
//
// Run:  npm run index:build
import { DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_USER } from "../src/config.js";
import { IndexingService } from "../src/services/indexingService.js";
import { closeAppPool } from "../src/appdb/pool.js";

async function main() {
  const request = {
    host: DB_HOST,
    port: DB_PORT,
    database: DB_NAME,
    username: DB_USER,
    password: DB_PASSWORD,
  };

  console.log("=".repeat(80));
  console.log("BUILDING DATABASE INDEX");
  console.log("=".repeat(80));

  const documents = await new IndexingService().buildIndex(request);

  console.log("");
  console.log("=".repeat(80));
  console.log("INDEX BUILT SUCCESSFULLY");
  console.log("=".repeat(80));
  console.log(`Indexed tables: ${documents.length}`);
  console.log(`Saved to the db_indexes table of ${process.env.APP_DATABASE_URL ? "your app database" : "(APP_DATABASE_URL is not set)"}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(closeAppPool);
