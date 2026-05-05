import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { buildRouterGraph } from "./graph/coding-router.js";

function parseArgs(argv: string[]) {
  const args = [...argv];
  const task = args.find((a) => !a.startsWith("--")) || "";
  const repoSummaryIdx = args.indexOf("--repo-summary");
  const testOutputIdx = args.indexOf("--test-output");
  return {
    task,
    repoSummaryPath: repoSummaryIdx >= 0 ? args[repoSummaryIdx + 1] : undefined,
    testOutputPath: testOutputIdx >= 0 ? args[testOutputIdx + 1] : undefined,
  };
}

async function main() {
  const { task, repoSummaryPath, testOutputPath } = parseArgs(process.argv.slice(2));
  if (!task) {
    console.log('Usage: npm run dev -- "<task>" [--repo-summary ./repo.md] [--test-output ./test-output.txt]');
    process.exit(1);
  }
  const repoRoot = process.cwd();
  const repoSummary = repoSummaryPath ? fs.readFileSync(path.resolve(repoRoot, repoSummaryPath), "utf8") : "";
  const testOutput = testOutputPath ? fs.readFileSync(path.resolve(repoRoot, testOutputPath), "utf8") : "";
  const app = await buildRouterGraph();
  const result = await app.invoke({ userTask: task, repoSummary, relevantFiles: [], stage: "planning", risk: null, selectedModel: null, contextScoutOutput: null, implementationOutput: "", reviewOutput: "", testOutput, failure: null, retryCount: 0, finalAnswer: "", repoRoot });

  console.log(`Selected model tier:\n${result.selectedModel}\n`);
  console.log(`Risk:\n${JSON.stringify(result.risk, null, 2)}\n`);
  console.log(`Context scout:\n${JSON.stringify(result.contextScoutOutput, null, 2)}\n`);
  console.log(`Implementation output:\n${result.implementationOutput}\n`);
  console.log(`Review/final:\n${result.finalAnswer}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
