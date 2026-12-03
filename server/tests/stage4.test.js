// Stage 4 tests: evaluation and benchmark scripts. Run with:   npm test
// These tests need no database and no Gemini key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  average,
  buildSummary,
  calculatePrecision,
  calculateRecall,
  evaluationPath,
  loadBenchmarkDatabase,
  loadJson,
  loadQuestions,
  normalizeResults,
  percent,
} from "../evaluation/lib.js";
import { evaluateQuestions } from "../evaluation/evaluator.js";
import { resultsMatch, runEndToEnd, selectQuestions } from "../evaluation/e2eEvaluator.js";
import { BenchmarkRunner } from "../benchmark/runner.js";
import { SqlValidator } from "../src/sql/sqlValidator.js";
import { ContextBuilder } from "../src/context/contextBuilder.js";

const quiet = () => {};

test("calculateRecall and calculatePrecision", () => {
  assert.equal(calculateRecall(["a", "b"], ["a", "c"]), 0.5);
  assert.equal(calculateRecall([], ["a"]), 1.0); // nothing needed = nothing missed
  assert.equal(calculatePrecision(["a", "b"], ["a", "c"]), 0.5);
  assert.equal(calculatePrecision(["a"], []), 0.0); // picked nothing
  assert.equal(calculatePrecision(["a"], ["a", "a"]), 1.0); // duplicates count once
});

test("average and percent", () => {
  assert.equal(average([]), 0);
  assert.equal(average([1, 2, 3]), 2);
  assert.equal(percent(0.8595), "85.95%");
});

test("normalizeResults ignores row order but not values", () => {
  const a = [{ x: 1, y: "a" }, { x: 2, y: "b" }];
  const b = [{ x: 2, y: "b" }, { x: 1, y: "a" }];
  assert.ok(resultsMatch(a, b));
  assert.ok(!resultsMatch(a, [{ x: 1, y: "a" }, { x: 2, y: "c" }]));
  assert.ok(!resultsMatch(a, [{ x: 1, y: "a" }]));
  assert.deepEqual(normalizeResults([]), []);
});

test("buildSummary reproduces the summary the Python version produced", async () => {
  // baseline-python/ holds results.json and summary.json written by the Python code.
  const results = await loadJson(evaluationPath("baseline-python/results.json"));
  const expected = await loadJson(evaluationPath("baseline-python/summary.json"));
  const actual = buildSummary(results);

  assert.deepEqual(Object.keys(actual), Object.keys(expected));

  const close = (a, b, path) => {
    if (typeof a === "number") {
      assert.ok(Math.abs(a - b) < 1e-9, `${path}: ${a} vs ${b}`);
    } else {
      assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), path);
      for (const key of Object.keys(a)) close(a[key], b[key], `${path}.${key}`);
    }
  };
  close(actual, expected, "summary");
  assert.equal(actual.overall.questions, 20);
});

test("questions.json: 20 unique questions with expected tables", async () => {
  const questions = await loadQuestions();
  assert.equal(questions.length, 20);
  assert.equal(new Set(questions.map((q) => q.id)).size, 20);

  for (const q of questions) {
    assert.ok(Array.isArray(q.expected_tables) && q.expected_tables.length > 0, q.id);
    assert.ok(["easy", "medium", "hard", "complex"].includes(q.difficulty), q.id);
  }
});

test("8 questions have ground-truth SQL, and each passes the SQL validator", async () => {
  const validator = new SqlValidator();
  const withTruth = (await loadQuestions()).filter((q) => q.ground_truth_sql);

  assert.deepEqual(withTruth.map((q) => q.id), ["B001", "B002", "B003", "B004", "B005", "B008", "B013", "B016"]);

  for (const q of withTruth) {
    assert.doesNotThrow(() => validator.validate(q.ground_truth_sql), q.id);
  }
});

test("the Northwind dataset lists its enabled questions", async () => {
  const lines = [];
  const enabled = await new BenchmarkRunner().run((line) => lines.push(line));
  assert.ok(enabled.length > 0);
  assert.match(lines[0], /^Loaded 20 benchmark questions\./);
  assert.equal(lines.length, 1 + enabled.length);
});

test("loadBenchmarkDatabase reads BENCHMARK_DB_* and names what is missing", () => {
  const env = {
    BENCHMARK_DB_HOST: "h", BENCHMARK_DB_PORT: "5433", BENCHMARK_DB_NAME: "northwind",
    BENCHMARK_DB_USERNAME: "u", BENCHMARK_DB_PASSWORD: "p",
  };
  assert.deepEqual(loadBenchmarkDatabase(env), {
    host: "h", port: 5433, database: "northwind", username: "u", password: "p",
  });
  assert.throws(
    () => loadBenchmarkDatabase({ BENCHMARK_DB_HOST: "h" }),
    /BENCHMARK_DB_PORT, BENCHMARK_DB_NAME, BENCHMARK_DB_USERNAME, BENCHMARK_DB_PASSWORD/
  );
});

test("evaluateQuestions gives the same result fields as the Python evaluator", async () => {
  const doc = (table, fkTargets = []) => ({
    table,
    structured: {
      columns: [{ name: "id", type: "integer" }],
      primary_keys: ["id"],
      foreign_keys: fkTargets.map((t) => ({ column: `${t}_id`, references: { table: t, column: "id" } })),
    },
    text: table,
    embedding: [0],
  });
  const documents = [doc("customers"), doc("orders", ["customers"]), doc("products")];

  // A fake retriever that always ranks orders, then products, then customers.
  const retriever = {
    retrieve: async () =>
      ["orders", "products", "customers"].map((table, i) => ({
        table, document: documents.find((d) => d.table === table),
        finalScore: 1 - i * 0.1, keywordScore: 0.5, semanticScore: 0.5,
      })),
  };

  const questions = [
    { id: "T1", difficulty: "easy", category: "single_table", question: "Q1", expected_tables: ["orders"] },
    { id: "T2", difficulty: "hard", category: "join", question: "Q2", expected_tables: ["orders", "customers", "missing_table"] },
  ];

  const results = await evaluateQuestions({
    questions, documents, retriever, contextBuilder: new ContextBuilder(), topK: 1, log: quiet,
  });

  assert.deepEqual(Object.keys(results[0]), [
    "id", "difficulty", "category", "question", "expected_tables", "retrieved_tables",
    "context_tables", "retrieval_recall", "context_recall", "context_table_count",
    "total_table_count", "context_ratio", "context_precision",
  ]);

  // topK=1 -> orders; its parent customers is added as context.
  assert.deepEqual(results[0].retrieved_tables, ["orders"]);
  assert.deepEqual(results[0].context_tables, ["orders", "customers"]);
  assert.equal(results[0].retrieval_recall, 1);
  assert.equal(results[0].context_precision, 0.5);
  assert.equal(results[0].total_table_count, 3);
  assert.ok(Math.abs(results[0].context_ratio - 2 / 3) < 1e-9);

  assert.ok(Math.abs(results[1].retrieval_recall - 1 / 3) < 1e-9);
  assert.ok(Math.abs(results[1].context_recall - 2 / 3) < 1e-9);
});

test("runEndToEnd records successes, wrong answers and failures", async () => {
  const rows = [{ n: 1 }];
  const service = {
    answerQuestion: async ({ question }) => {
      if (question === "boom") throw new Error("Gemini is down");
      return {
        sql: "SELECT 1", results: question === "wrong" ? [{ n: 2 }] : rows,
        repair_attempted: false, repair_successful: false,
        prompt_tokens: 10, completion_tokens: 5, total_tokens: 15,
        timings: { total_ms: 12.5 },
      };
    },
    executor: { execute: async () => rows },
  };
  const q = (id, question, truth = "SELECT 1") => ({ id, difficulty: "easy", category: "c", question, ground_truth_sql: truth });

  const results = await runEndToEnd({
    questions: [q("A", "ok"), q("B", "wrong"), q("C", "boom"), q("D", "ok", undefined)].map((x) =>
      x.id === "D" ? { ...x, ground_truth_sql: undefined } : x
    ),
    service, database: {}, documents: [], log: quiet,
  });

  assert.equal(results[0].result_correct, true);
  assert.equal(results[0].execution_success, true);
  assert.equal(results[0].total_tokens, 15);
  assert.equal(results[1].result_correct, false);
  assert.equal(results[2].execution_success, false);
  assert.equal(results[2].error, "Error: Gemini is down");
  assert.equal(results[2].sql, null);
  assert.equal(typeof results[2].timings.total_ms, "number");
  // No ground-truth SQL: the run succeeds but the answer is "not checked".
  assert.equal(results[3].execution_success, true);
  assert.equal(results[3].result_correct, null);
});

test("selectQuestions: default B001-B005, explicit ids, --all", async () => {
  const questions = await loadQuestions();
  assert.deepEqual(selectQuestions(questions, []).map((q) => q.id), ["B001", "B002", "B003", "B004", "B005"]);
  assert.deepEqual(selectQuestions(questions, ["B007", "B010"]).map((q) => q.id), ["B007", "B010"]);
  assert.equal(selectQuestions(questions, ["--all"]).length, 20);
});

test("npm scripts for Stage 4 exist", async () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const pkg = JSON.parse(await readFile(join(here, "..", "package.json"), "utf-8"));
  for (const name of ["index:build", "eval:retrieval", "eval:e2e", "eval:summary", "benchmark:list"]) {
    assert.ok(pkg.scripts[name], name);
  }
});
