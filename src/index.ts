import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import { buildRouterGraph } from "./graph/coding-router.js";
import { RouterOptionsSchema, type RouterOptions } from "./schemas.js";

export async function readStdinIfPiped(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8").trim();
}

export interface ParsedArgs {
  task: string;
  optionsPath?: string;
  repoSummaryPath?: string;
  testOutputPath?: string;
  maxScoutToolCalls?: number;
  modelOverrides: { cheap?: string; mid?: string; frontier?: string };
}

export function parseArgs(argv: string[]) {
  const program = new Command();
  program
    .argument("[task]", "the task to execute")
    .option("-o, --options <path>", "path to router options JSON file")
    .option("--repo-summary <path>", "path to repo summary file")
    .option("--test-output <path>", "path to test output file")
    .option(
      "--max-scout-tool-calls <number>",
      "max context scout tool calls",
      parseInt,
    )
    .option("--model-cheap <name>", "override cheap model name")
    .option("--model-mid <name>", "override mid model name")
    .option("--model-frontier <name>", "override frontier model name");
  program.parse(argv, { from: "user" });
  const [task] = program.args;
  const opts = program.opts();
  return {
    task: task ?? "",
    optionsPath: opts.options,
    repoSummaryPath: opts.repoSummary,
    testOutputPath: opts.testOutput,
    maxScoutToolCalls: opts.maxScoutToolCalls,
    modelOverrides: {
      cheap: opts.modelCheap,
      mid: opts.modelMid,
      frontier: opts.modelFrontier,
    },
  };
}

export function loadOptions(
  repoRoot: string,
  optionsPath?: string,
  cliOverrides?: Partial<RouterOptions>,
): RouterOptions {
  const defaults = RouterOptionsSchema.parse({ repoRoot });
  if (!optionsPath) return { ...defaults, ...cliOverrides };
  const raw = fs.readFileSync(path.resolve(repoRoot, optionsPath), "utf8");
  const fromFile = RouterOptionsSchema.parse({ repoRoot, ...JSON.parse(raw) });
  return { ...fromFile, ...cliOverrides };
}

export async function runCli(
  argv = process.argv.slice(2),
  graphFactory: typeof buildRouterGraph = buildRouterGraph,
) {
  const repoRoot = process.cwd();
  const parsed = parseArgs(argv);
  const pipedTask = await readStdinIfPiped();
  const task = parsed.task || pipedTask;
  if (!task) {
    console.log(
      'Usage: npm run dev -- "<task>" [--options ./router-options.json]\\n       echo "<task>" | npm run dev -- --options ./router-options.json',
    );
    return 1;
  }
  const options = loadOptions(repoRoot, parsed.optionsPath, {
    repoSummaryPath: parsed.repoSummaryPath,
    testOutputPath: parsed.testOutputPath,
    maxScoutToolCalls: parsed.maxScoutToolCalls,
    modelOverrides: parsed.modelOverrides,
  });
  const repoSummary = options.repoSummaryPath
    ? fs.readFileSync(
        path.resolve(options.repoRoot, options.repoSummaryPath),
        "utf8",
      )
    : "";
  const testOutput = options.testOutputPath
    ? fs.readFileSync(
        path.resolve(options.repoRoot, options.testOutputPath),
        "utf8",
      )
    : "";

  const app = await graphFactory();
  const result = await app.invoke({
    userTask: task,
    repoSummary,
    relevantFiles: [],
    stage: "planning",
    risk: null,
    selectedModel: null,
    contextScoutOutput: null,
    implementationOutput: "",
    reviewOutput: "",
    testOutput,
    failure: null,
    retryCount: 0,
    finalAnswer: "",
    repoRoot: options.repoRoot,
    maxScoutToolCalls: options.maxScoutToolCalls,
    modelOverrides: options.modelOverrides,
  });
  console.log(`Selected model tier:\n${result.selectedModel}\n`);
  console.log(`Risk:\n${JSON.stringify(result.risk, null, 2)}\n`);
  console.log(
    `Context scout:\n${JSON.stringify(result.contextScoutOutput, null, 2)}\n`,
  );
  console.log(`Implementation output:\n${result.implementationOutput}\n`);
  console.log(`Review/final:\n${result.finalAnswer}\n`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli()
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
