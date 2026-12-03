// New in Stage 7. Settings that change between your laptop and the public server.
//
// They are functions (not constants) so each call reads process.env again.
// That keeps the tests simple: a test can change an environment variable and
// the next request sees it.

// Can users connect to databases on private/internal addresses
// (localhost, 10.x.x.x, 192.168.x.x ...)?
//   - On your laptop: yes (default), otherwise you could not use your own database.
//   - On the public server: NO. Otherwise a visitor could make YOUR server
//     connect to things inside its own network. Set ALLOW_PRIVATE_HOSTS=false.
export function allowPrivateHosts() {
  return process.env.ALLOW_PRIVATE_HOSTS !== "false";
}

// How to use SSL (encrypted connection) for databases on public addresses.
//   "require"   (default) encrypted AND the server certificate is checked
//   "no-verify" encrypted, certificate not checked (for self-signed certificates)
//   "disable"   no encryption
export function dbSslMode() {
  const mode = (process.env.DB_SSL ?? "require").toLowerCase();
  return ["require", "no-verify", "disable"].includes(mode) ? mode : "require";
}

// Turn on the rate limiters (set RATE_LIMITS=on on the public server).
export function rateLimitsEnabled() {
  return process.env.RATE_LIMITS === "on";
}

// Largest number of tables we will index in one go (0 = no limit).
// Every table costs Gemini calls, so the public server sets a limit.
export function maxIndexTables() {
  const value = Number(process.env.MAX_INDEX_TABLES ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

// Details of the built-in demo database, or null when none is configured.
// DEMO_DATABASE_URL looks like postgres://user:password@host/dbname
export function demoDatabase() {
  const url = process.env.DEMO_DATABASE_URL;

  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(url);

    return {
      host: parsed.hostname,
      port: Number(parsed.port || 5432),
      database: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
      username: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
    };
  } catch {
    return null;
  }
}
