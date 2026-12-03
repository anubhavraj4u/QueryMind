// Python original: evaluation/summarize.py
//
// Averages evaluation/results.json (made by evaluator.js) into
// evaluation/summary.json: overall, by difficulty and by category.
//
// Run:  npm run eval:summary
import { writeFile } from "node:fs/promises";
import {
  buildSummary,
  evaluationPath,
  isMainModule,
  loadJson,
  percent,
} from "./lib.js";

async function main() {
  const results = await loadJson(evaluationPath("results.json"));
  const summary = buildSummary(results);

  const summaryPath = evaluationPath("summary.json");
  await writeFile(summaryPath, JSON.stringify(summary, null, 2), "utf-8");

  const overall = summary.overall;

  console.log("DBSynaptix Retrieval Benchmark");
  console.log("=".repeat(40));
  console.log(`Questions:         ${overall.questions}`);
  console.log(`Retrieval Recall:  ${percent(overall.retrieval_recall)}`);
  console.log(`Context Recall:    ${percent(overall.context_recall)}`);
  console.log(`Context Ratio:     ${percent(overall.context_ratio)}`);
  console.log(`Perfect Retrieval: ${overall.perfect_retrieval_cases}/${overall.questions}`);
  console.log(`Perfect Context:   ${overall.perfect_context_cases}/${overall.questions}`);
  console.log(`Context Precision: ${percent(overall.context_precision)}`);
  console.log();
  console.log(`Saved summary to ${summaryPath}`);
}

if (isMainModule(import.meta.url)) {
  main().catch((error) => {
    if (error.code === "ENOENT") {
      console.error("evaluation/results.json not found. Run  npm run eval:retrieval  first.");
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  });
}
