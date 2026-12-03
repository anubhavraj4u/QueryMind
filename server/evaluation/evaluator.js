// Python original: evaluation/evaluator.py
//
// Tests RETRIEVAL and CONTEXT building on the 20 benchmark questions.
// It never runs any SQL. For every question it asks:
//   - did the top 3 tables include the ones the question needs?  (retrieval recall)
//   - after adding foreign-key neighbours, are they all there?   (context recall)
//   - how many of the chosen tables were really needed?          (context precision)
//
// Run:  npm run eval:retrieval
// Needs: GEMINI_API_KEY, APP_DATABASE_URL, BENCHMARK_DB_*  and an indexed database.
import { writeFile } from "node:fs/promises";
import { RetrievalEngine } from "../src/ai/retrieval.js";
import { ContextBuilder } from "../src/context/contextBuilder.js";
import { IndexingService } from "../src/services/indexingService.js";
import { closeAppPool } from "../src/appdb/pool.js";
import {
  calculatePrecision,
  calculateRecall,
  evaluationPath,
  isMainModule,
  loadBenchmarkDatabase,
  loadQuestions,
  percent,
} from "./lib.js";

const TOP_K = 3;

// For these questions, also print the complete ranking (useful for debugging).
const DEBUG_RANKING_IDS = new Set(["B011", "B019"]);

// The testable part: no files, no network. `log` lets tests stay quiet.
export async function evaluateQuestions({
  questions,
  documents,
  retriever,
  contextBuilder,
  topK = TOP_K,
  log = console.log,
}) {
  const results = [];

  for (const benchmark of questions) {
    const { question, expected_tables: expectedTables } = benchmark;

    const retrievalResults = await retriever.retrieve(documents, question);

    if (DEBUG_RANKING_IDS.has(benchmark.id)) {
      log("");
      log(`FULL RANKING - ${benchmark.id}`);

      retrievalResults.forEach((result, index) => {
        log(
          index + 1,
          result.table,
          `final=${result.finalScore.toFixed(4)}`,
          `keyword=${result.keywordScore.toFixed(4)}`,
          `semantic=${result.semanticScore.toFixed(4)}`
        );
      });

      log("");
    }

    const initialTables = retrievalResults.slice(0, topK).map((r) => r.table);

    const context = contextBuilder.expand(retrievalResults, documents, topK);
    const contextTables = context.map((document) => document.table);

    const retrievalRecall = calculateRecall(expectedTables, initialTables);
    const contextRecall = calculateRecall(expectedTables, contextTables);
    const contextPrecision = calculatePrecision(expectedTables, contextTables);
    const contextRatio = documents.length > 0 ? contextTables.length / documents.length : 0;

    // The key names match the Python version, so old and new results compare.
    results.push({
      id: benchmark.id,
      difficulty: benchmark.difficulty,
      category: benchmark.category,
      question,

      expected_tables: expectedTables,
      retrieved_tables: initialTables,
      context_tables: contextTables,

      retrieval_recall: retrievalRecall,
      context_recall: contextRecall,

      context_table_count: contextTables.length,
      total_table_count: documents.length,
      context_ratio: contextRatio,

      context_precision: contextPrecision,
    });

    log("=".repeat(70));
    log(`${benchmark.id} | ${benchmark.difficulty}`);
    log(question);
    log(`Expected : ${JSON.stringify(expectedTables)}`);
    log(`Retrieved: ${JSON.stringify(initialTables)}`);
    log(`Context  : ${JSON.stringify(contextTables)}`);
    log(`Retrieval Recall: ${percent(retrievalRecall)}`);
    log(`Context Recall:   ${percent(contextRecall)}`);
    log(`Context Ratio:    ${percent(contextRatio)}`);
    log(`Context Precision: ${percent(contextPrecision)}`);
  }

  return results;
}

async function main() {
  const questions = await loadQuestions();
  const database = loadBenchmarkDatabase();

  const documents = await new IndexingService().loadIndex(database);

  console.log(`Loaded ${documents.length} indexed tables`);
  console.log(`Loaded ${questions.length} benchmark questions`);
  console.log();

  const results = await evaluateQuestions({
    questions,
    documents,
    retriever: new RetrievalEngine(),
    contextBuilder: new ContextBuilder(),
  });

  const resultsPath = evaluationPath("results.json");
  await writeFile(resultsPath, JSON.stringify(results, null, 2), "utf-8");

  console.log();
  console.log(`Saved benchmark results to ${resultsPath}`);
}

// Only run main() when started with "node evaluation/evaluator.js".
if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(closeAppPool); // close the database pool so Node can exit
}
