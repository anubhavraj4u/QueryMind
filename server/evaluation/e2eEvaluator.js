// Python original: evaluation/e2e_evaluator.py
//
// END-TO-END test: for each question run the whole pipeline (retrieve ->
// Gemini writes SQL -> validate -> execute -> repair), then run the known-good
// "ground truth" SQL and compare the two sets of rows.
//
// Run:  npm run eval:e2e              (questions B001 to B005, like Python)
//       npm run eval:e2e -- B007 B010 (only these)
//       npm run eval:e2e -- --all     (all 20)
// Needs: GEMINI_API_KEY, APP_DATABASE_URL, BENCHMARK_DB_*  and an indexed database.
import { writeFile } from "node:fs/promises";
import { TextToSqlService } from "../src/services/textToSqlService.js";
import { IndexingService } from "../src/services/indexingService.js";
import { closeAppPool } from "../src/appdb/pool.js";
import {
  evaluationPath,
  isMainModule,
  loadBenchmarkDatabase,
  loadQuestions,
  normalizeResults,
} from "./lib.js";

const DEFAULT_IDS = ["B001", "B002", "B003", "B004", "B005"];

// Is the answer the same as the ground truth? (same rows, any order)
export function resultsMatch(actualRows, expectedRows) {
  return (
    JSON.stringify(normalizeResults(actualRows)) ===
    JSON.stringify(normalizeResults(expectedRows))
  );
}

// The testable part: `service` can be a fake in tests.
export async function runEndToEnd({
  questions,
  service,
  database,
  documents,
  log = console.log,
}) {
  const benchmarkResults = [];

  for (const benchmark of questions) {
    log("=".repeat(70));
    log(`${benchmark.id} | ${benchmark.difficulty}`);
    log(benchmark.question);

    const started = performance.now();
    let benchmarkResult;

    try {
      const result = await service.answerQuestion({
        question: benchmark.question,
        request: database,
        documents,
      });

      // Only 8 of the 20 questions have a ground-truth SQL. Python crashed on
      // the others. Here they are recorded with result_correct = null
      // ("not checked") and the run carries on.
      let resultCorrect = null;

      if (benchmark.ground_truth_sql) {
        const expectedRows = await service.executor.execute(
          benchmark.ground_truth_sql,
          database
        );

        resultCorrect = resultsMatch(result.results, expectedRows);
      }

      benchmarkResult = {
        id: benchmark.id,
        difficulty: benchmark.difficulty,
        category: benchmark.category,
        question: benchmark.question,
        result_correct: resultCorrect,
        execution_success: true,
        error: null,

        sql: result.sql,
        row_count: result.results.length,

        repair_attempted: result.repair_attempted,
        repair_successful: result.repair_successful,

        prompt_tokens: result.prompt_tokens,
        completion_tokens: result.completion_tokens,
        total_tokens: result.total_tokens,

        timings: result.timings,
      };

      log("Execution: SUCCESS");
      log(`Correct:   ${resultCorrect === null ? "not checked (no ground-truth SQL)" : resultCorrect}`);
      log(`Rows:      ${result.results.length}`);
      log(`Repair:    ${result.repair_attempted}`);
      log(`Tokens:    ${result.total_tokens}`);
      log(`Total:     ${result.timings.total_ms.toFixed(2)} ms`);
    } catch (error) {
      const elapsedMs = Math.round((performance.now() - started) * 100) / 100;

      // Python: f"{type(error).__name__}: {error}"
      const description = `${error.constructor.name}: ${error.message}`;

      benchmarkResult = {
        id: benchmark.id,
        difficulty: benchmark.difficulty,
        category: benchmark.category,
        question: benchmark.question,

        execution_success: false,
        error: description,

        sql: null,
        row_count: null,

        repair_attempted: null,
        repair_successful: null,

        prompt_tokens: null,
        completion_tokens: null,
        total_tokens: null,

        timings: { total_ms: elapsedMs },
      };

      log("Execution: FAILED");
      log(`Error:     ${description}`);
    }

    benchmarkResults.push(benchmarkResult);
  }

  return benchmarkResults;
}

// Which questions to run, from the command line.
export function selectQuestions(questions, args) {
  if (args.includes("--all")) {
    return questions;
  }

  const ids = args.length > 0 ? args : DEFAULT_IDS;

  return questions.filter((question) => ids.includes(question.id));
}

async function main() {
  const questions = await loadQuestions();
  const database = loadBenchmarkDatabase();
  const documents = await new IndexingService().loadIndex(database);

  // process.argv = ["node", "script.js", ...your arguments]
  const selected = selectQuestions(questions, process.argv.slice(2));

  console.log(`Running ${selected.length} end-to-end benchmark case(s)`);
  console.log();

  const results = await runEndToEnd({
    questions: selected,
    service: new TextToSqlService(),
    database,
    documents,
  });

  const resultsPath = evaluationPath("e2e_results.json");
  await writeFile(resultsPath, JSON.stringify(results, null, 2), "utf-8");

  console.log();
  console.log(`Saved results to ${resultsPath}`);
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(closeAppPool);
}
