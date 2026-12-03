// Shared helpers for the evaluation scripts.
// Python originals: the small functions inside evaluation/*.py
//
// Everything here is a plain function with no database or Gemini calls, so it
// is easy to test.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The folder this file lives in (server/evaluation).
// Python used paths like Path("evaluation/questions.json"), which only worked
// if you ran the script from the project root. This works from anywhere.
const EVALUATION_DIR = dirname(fileURLToPath(import.meta.url));

export function evaluationPath(fileName) {
  return join(EVALUATION_DIR, fileName);
}

export async function loadJson(path) {
  return JSON.parse(await readFile(path, "utf-8"));
}

export function loadQuestions() {
  return loadJson(evaluationPath("questions.json"));
}

// Python: if __name__ == "__main__": main()
// A script file can also be imported by tests. This tells us whether the file
// was started directly with "node file.js" (true) or imported (false).
export function isMainModule(importMetaUrl) {
  return importMetaUrl === pathToFileURL(process.argv[1]).href;
}

// "86.00%"  (Python: f"{value:.2%}")
export function percent(value) {
  return `${(value * 100).toFixed(2)}%`;
}

// Login for the database the benchmark questions are about.
// Same variable names as the Python version.
export function loadBenchmarkDatabase(env = process.env) {
  const required = [
    "BENCHMARK_DB_HOST",
    "BENCHMARK_DB_PORT",
    "BENCHMARK_DB_NAME",
    "BENCHMARK_DB_USERNAME",
    "BENCHMARK_DB_PASSWORD",
  ];

  const missing = required.filter((name) => !env[name]);

  if (missing.length > 0) {
    throw new Error(
      "Missing benchmark environment variables: " + missing.join(", ")
    );
  }

  return {
    host: env.BENCHMARK_DB_HOST,
    port: Number(env.BENCHMARK_DB_PORT),
    database: env.BENCHMARK_DB_NAME,
    username: env.BENCHMARK_DB_USERNAME,
    password: env.BENCHMARK_DB_PASSWORD,
  };
}

// ---- Metrics ----------------------------------------------------------------

// Recall = of the tables the question NEEDS, how many did we find?
export function calculateRecall(expectedTables, actualTables) {
  const expected = new Set(expectedTables);
  const actual = new Set(actualTables);

  if (expected.size === 0) {
    return 1.0;
  }

  // Python: len(expected & actual)  (the overlap of two sets)
  const found = [...expected].filter((table) => actual.has(table)).length;

  return found / expected.size;
}

// Precision = of the tables we PICKED, how many were needed?
export function calculatePrecision(expectedTables, actualTables) {
  const expected = new Set(expectedTables);
  const actual = new Set(actualTables);

  if (actual.size === 0) {
    return 0.0;
  }

  const found = [...actual].filter((table) => expected.has(table)).length;

  return found / actual.size;
}

// Rows as comparable values, ignoring row order.
// Python: sorted([tuple(row.values()) for row in rows], key=repr)
export function normalizeResults(rows) {
  return rows
    .map((row) => JSON.stringify(Object.values(row)))
    .sort();
}

export function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// ---- Summary ----------------------------------------------------------------

export function summarizeGroup(results) {
  return {
    questions: results.length,

    retrieval_recall: average(results.map((r) => r.retrieval_recall)),
    context_recall: average(results.map((r) => r.context_recall)),
    context_ratio: average(results.map((r) => r.context_ratio)),

    perfect_retrieval_cases: results.filter((r) => r.retrieval_recall === 1.0).length,
    perfect_context_cases: results.filter((r) => r.context_recall === 1.0).length,

    context_precision: average(results.map((r) => r.context_precision)),
  };
}

// Python: defaultdict(list) grouping, then a dict comprehension.
function groupBy(results, field) {
  const groups = new Map();

  for (const result of results) {
    const key = result[field];

    if (!groups.has(key)) {
      groups.set(key, []);
    }

    groups.get(key).push(result);
  }

  return groups;
}

function summarizeGroups(groups) {
  return Object.fromEntries(
    [...groups].map(([name, group]) => [name, summarizeGroup(group)])
  );
}

export function buildSummary(results) {
  return {
    overall: summarizeGroup(results),
    by_difficulty: summarizeGroups(groupBy(results, "difficulty")),
    by_category: summarizeGroups(groupBy(results, "category")),
  };
}
