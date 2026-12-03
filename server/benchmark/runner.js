// Python original: benchmark/config.py + benchmark/runner.py
//
// The Python runner was an unfinished placeholder: it loaded the Northwind
// question list and printed the enabled ones. This keeps the same behaviour.
// (The real benchmark work happens in evaluation/.)
//
// Run:  npm run benchmark:list
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadJson } from "../evaluation/lib.js";

const DATASET = "northwind";

export const QUESTIONS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "datasets",
  DATASET,
  "questions.json"
);

export class BenchmarkRunner {
  constructor(questionsPath = QUESTIONS_PATH) {
    this.questionsPath = questionsPath;
  }

  loadQuestions() {
    return loadJson(this.questionsPath);
  }

  async run(log = console.log) {
    const questions = await this.loadQuestions();

    log(`Loaded ${questions.length} benchmark questions.\n`);

    const enabled = questions.filter((question) => question.enabled);

    for (const question of enabled) {
      log(`${question.id}: ${question.question}`);
    }

    return enabled;
  }
}

if (isMainModule(import.meta.url)) {
  new BenchmarkRunner().run();
}
