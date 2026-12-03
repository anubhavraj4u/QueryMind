import { Link, useNavigate } from "react-router-dom";
import { FormEvent, useEffect, useState } from "react";
import { API_URL } from "../api";

export default function ConnectPage() {
  // Next.js: useRouter().push(...)   React Router: useNavigate()(...)
  const navigate = useNavigate();
  const [form, setForm] = useState({
    host: "localhost",
    port: "5432",
    database: "",
    username: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [indexing, setIndexing] = useState(false);

  // Does this server offer a built-in demo database? (null = no / not known yet)
  const [demo, setDemo] = useState<{ name: string } | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/database/demo`)
      .then((response) => response.json())
      .then((data) => {
        if (data.available) {
          setDemo({ name: data.name });
        }
      })
      .catch(() => {
        // No API or no demo: just don't show the button.
      });
  }, []);

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");
    setSuccess(false);

    try {
      const response = await fetch(
        `${API_URL}/database/connect`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            host: form.host,
            port: Number(form.port),
            database: form.database,
            username: form.username,
            password: form.password,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(
          data.detail || data.message || "Failed to connect to database.",
        );
      }

      setSuccess(true);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to connect to database.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Used by both the form ("Index Database") and the demo button.
  // `connection` is what gets sent to the API as the database login.
  async function indexAndOpen(connection: Record<string, unknown>) {
    setIndexing(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/database/index`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(connection),
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(
          data.detail || data.message || "Failed to index database.",
        );
      }

      const schemaResponse = await fetch(`${API_URL}/database/schema`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(connection),
      });

      const schemaData = await schemaResponse.json();

      if (!schemaResponse.ok || schemaData.success === false) {
        throw new Error(
          schemaData.detail ||
            schemaData.message ||
            "Failed to retrieve database schema.",
        );
      }

      sessionStorage.setItem(
        "querymind_schema",
        JSON.stringify(schemaData.data),
      );

      sessionStorage.setItem(
        "querymind_connection",
        JSON.stringify(connection),
      );

      navigate("/workspace");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Failed to index database.",
      );
    } finally {
      setIndexing(false);
    }
  }

  function handleIndexDatabase() {
    return indexAndOpen({
      host: form.host,
      port: Number(form.port),
      database: form.database,
      username: form.username,
      password: form.password,
    });
  }

  // The demo login lives on the server. The browser only sends { demo: true }
  // (plus placeholder fields the workspace page expects to see).
  function handleDemo() {
    return indexAndOpen({
      host: "demo",
      port: 5432,
      database: demo?.name ?? "demo",
      username: "demo",
      password: "",
      demo: true,
    });
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary";

  return (
    <main className="min-h-screen bg-background">
      <nav className="border-b border-border">
        <div className="mx-auto flex h-18 max-w-[1600px] items-center px-8">
          <Link to="/" className="flex items-center gap-3">
            <img
              src="/querymind-icon.png"
              alt=""
              width={40}
              height={40}
              className="h-10 w-10 rounded-lg object-contain"
            />

            <span className="text-lg font-semibold tracking-tight">
              QueryMind
            </span>
          </Link>
        </div>
      </nav>

      <section className="mx-auto grid min-h-[calc(100vh-72px)] max-w-[1200px] items-center gap-16 px-8 py-16 lg:grid-cols-2">
        <div>
          <div className="mb-5 text-sm font-medium text-primary">
            DATABASE CONNECTION
          </div>

          <h1 className="text-5xl font-semibold tracking-[-0.04em]">
            Connect your database.
          </h1>

          <p className="mt-6 max-w-lg text-lg leading-8 text-foreground-secondary">
            Connect PostgreSQL to build a semantic representation of your schema
            and start querying your data with natural language.
          </p>

          <div className="mt-10 space-y-5 text-sm text-foreground-secondary">
            <Feature number="01" text="Extract database metadata" />
            <Feature number="02" text="Generate semantic knowledge" />
            <Feature number="03" text="Build retrieval embeddings" />
            <Feature number="04" text="Query with natural language" />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-8">
          <div>
            <h2 className="text-xl font-semibold">PostgreSQL</h2>

            <p className="mt-2 text-sm text-foreground-secondary">
              Enter the connection details for your database.
            </p>
          </div>

          {demo && (
            <div className="mt-8 rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p className="text-sm font-medium">No database handy?</p>
              <p className="mt-1 text-xs text-foreground-secondary">
                Try QueryMind on a sample retail database (Northwind). The
                first time it is indexed, which can take a minute.
              </p>
              <button
                type="button"
                onClick={handleDemo}
                disabled={indexing}
                className="mt-3 w-full rounded-xl border border-primary/40 bg-primary/10 px-5 py-3 text-sm font-medium text-primary transition hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {indexing ? "Preparing demo..." : "Try the demo database"}
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="grid gap-5 sm:grid-cols-[1fr_140px]">
              <label className="text-sm text-foreground-secondary">
                Host
                <input
                  value={form.host}
                  onChange={(event) => updateField("host", event.target.value)}
                  className={inputClass}
                  placeholder="localhost"
                  required
                />
              </label>

              <label className="text-sm text-foreground-secondary">
                Port
                <input
                  type="number"
                  value={form.port}
                  onChange={(event) => updateField("port", event.target.value)}
                  className={inputClass}
                  placeholder="5432"
                  required
                />
              </label>
            </div>

            <label className="block text-sm text-foreground-secondary">
              Database
              <input
                value={form.database}
                onChange={(event) =>
                  updateField("database", event.target.value)
                }
                className={inputClass}
                placeholder="northwind"
                required
              />
            </label>

            <label className="block text-sm text-foreground-secondary">
              Username
              <input
                value={form.username}
                onChange={(event) =>
                  updateField("username", event.target.value)
                }
                className={inputClass}
                placeholder="postgres"
                required
              />
            </label>

            <label className="block text-sm text-foreground-secondary">
              Password
              <input
                type="password"
                value={form.password}
                onChange={(event) =>
                  updateField("password", event.target.value)
                }
                className={inputClass}
                placeholder="••••••••"
                required
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-primary px-5 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Connecting..." : "Connect Database"}
            </button>
            {error && (
              <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
                {error}
              </div>
            )}

            {success && (
              <div className="space-y-3">
                <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
                  Database connected successfully.
                </div>

                <button
                  type="button"
                  onClick={handleIndexDatabase}
                  disabled={indexing}
                  className="w-full rounded-xl border border-primary/40 bg-primary/10 px-5 py-3 text-sm font-medium text-primary transition hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {indexing ? "Building semantic index..." : "Index Database"}
                </button>
              </div>
            )}
          </form>

          <p className="mt-5 text-center text-xs text-foreground-muted">
            Credentials are used only to connect to your database.
          </p>
        </div>
      </section>
    </main>
  );
}

function Feature({ number, text }: { number: string; text: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="font-mono text-xs text-foreground-muted">{number}</span>

      <span>{text}</span>
    </div>
  );
}
