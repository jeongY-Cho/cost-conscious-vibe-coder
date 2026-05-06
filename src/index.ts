import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { buildRouterGraph } from "./graph/coding-router.js";
import { RouterOptionsSchema, type RouterOptions } from "./schemas.js";

export async function readStdinIfPiped(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8").trim();
}

export function parseArgs(argv: string[]) {
  const args = [...argv];
  const optionsIdx = args.indexOf("--options");
  const optionsPath = optionsIdx >= 0 ? args[optionsIdx + 1] : undefined;
  const task = args.find((a, i) => !a.startsWith("--") && (i === 0 || args[i - 1] !== "--options")) || "";
  return { task, optionsPath };
}

export function loadOptions(repoRoot: string, optionsPath?: string): RouterOptions {
  if (!optionsPath) return RouterOptionsSchema.parse({ repoRoot });
  const raw = fs.readFileSync(path.resolve(repoRoot, optionsPath), "utf8");
  return RouterOptionsSchema.parse({ repoRoot, ...JSON.parse(raw) });
}

export async function runCli(argv = process.argv.slice(2), graphFactory: typeof buildRouterGraph = buildRouterGraph) {
  const repoRoot = process.cwd();
  const parsed = parseArgs(argv);
  const pipedTask = await readStdinIfPiped();
  const task = parsed.task || pipedTask;
  if (!task) {
    console.log('Usage: npm run dev -- "<task>" [--options ./router-options.json]\\n       echo "<task>" | npm run dev -- --options ./router-options.json');
    return 1;
  }
  const options = loadOptions(repoRoot, parsed.optionsPath);
  const repoSummary = options.repoSummaryPath ? fs.readFileSync(path.resolve(options.repoRoot, options.repoSummaryPath), "utf8") : "";
  const testOutput = options.testOutputPath ? fs.readFileSync(path.resolve(options.repoRoot, options.testOutputPath), "utf8") : "";

  const app = await graphFactory();
  const result = await app.invoke({ userTask: task, repoSummary, relevantFiles: [], stage: "planning", risk: null, selectedModel: null, contextScoutOutput: null, implementationOutput: "", reviewOutput: "", testOutput, failure: null, retryCount: 0, finalAnswer: "", repoRoot: options.repoRoot, maxScoutToolCalls: options.maxScoutToolCalls, modelOverrides: options.modelOverrides });
  console.log(`Selected model tier:\n${result.selectedModel}\n`);
  console.log(`Risk:\n${JSON.stringify(result.risk, null, 2)}\n`);
  console.log(`Context scout:\n${JSON.stringify(result.contextScoutOutput, null, 2)}\n`);
  console.log(`Implementation output:\n${result.implementationOutput}\n`);
  console.log(`Review/final:\n${result.finalAnswer}\n`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().then((code) => process.exit(code)).catch((err) => { console.error(err); process.exit(1); });
}
