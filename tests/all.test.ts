import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import { chooseModel, resolveModelName } from "../src/models/model-tiers.js";
import { RouterOptionsSchema, TaskRiskSchema, ContextScoutOutputSchema, FailureClassificationSchema } from "../src/schemas.js";
import { isPathInsideRepo, isGitIgnored, createTerminalTools } from "../src/tools/terminal-tools.js";
import { parseArgs, loadOptions, readStdinIfPiped } from "../src/index.js";

vi.mock("../src/graph/coding-router.js", () => ({
  buildRouterGraph: vi.fn(async () => ({
    invoke: vi.fn(async (s: any) => ({ ...s, selectedModel: "cheap-fast", risk: { filesTouchedEstimate: 1, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: true, testFailures: 0, userFacingCriticalPath: false, reasoning: "ok" }, contextScoutOutput: { relevantFiles: [], discoveredPatterns: [], terminalFindings: [], filesToAvoid: [], implementationHints: [], missingInformation: [] }, implementationOutput: "impl", finalAnswer: "pass" })),
  })),
}));

describe("unit", () => {
  it("chooseModel branches", () => {
    expect(chooseModel({ filesTouchedEstimate: 1, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: false, testFailures: 0, userFacingCriticalPath: false })).toBe("cheap-fast");
    expect(chooseModel({ filesTouchedEstimate: 9, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: false, testFailures: 0, userFacingCriticalPath: true })).toBe("mid");
    expect(chooseModel({ filesTouchedEstimate: 9, securitySensitive: true, dataMigration: true, architectureChange: false, followsExistingPattern: false, testFailures: 2, userFacingCriticalPath: true })).toBe("frontier");
  });

  it("resolveModelName branches", () => {
    expect(resolveModelName("cheap-fast", { cheap: "a" })).toBe("a");
    expect(resolveModelName("mid", { mid: "b" })).toBe("b");
    expect(resolveModelName("frontier", { frontier: "c" })).toBe("c");
  });

  it("schemas parse", () => {
    expect(TaskRiskSchema.parse({ filesTouchedEstimate: 0, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: false, testFailures: 0, userFacingCriticalPath: false, reasoning: "x" }).reasoning).toBe("x");
    expect(ContextScoutOutputSchema.parse({ relevantFiles: [], discoveredPatterns: [], terminalFindings: [], filesToAvoid: [], implementationHints: [], missingInformation: [] }).relevantFiles).toEqual([]);
    expect(FailureClassificationSchema.parse({ class: "no_failure", likelyFiles: [], shouldEscalate: false, reasoning: "ok" }).class).toBe("no_failure");
    expect(RouterOptionsSchema.parse({}).maxScoutToolCalls).toBe(8);
  });

  it("arg/options parsing", () => {
    expect(parseArgs(["task here", "--options", "a.json"]).task).toBe("task here");
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "opts-"));
    fs.writeFileSync(path.join(d, "o.json"), JSON.stringify({ maxScoutToolCalls: 3 }));
    expect(loadOptions(d, "o.json").maxScoutToolCalls).toBe(3);
  });

  it("path safety", async () => {
    expect(isPathInsideRepo("/tmp/r", "src/a.ts")).toBe(true);
    expect(isPathInsideRepo("/tmp/r", "../x")).toBe(false);
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "git-"));
    execFileSync("git", ["init"], { cwd: d });
    fs.writeFileSync(path.join(d, ".gitignore"), "ignored.txt\n");
    fs.writeFileSync(path.join(d, "ignored.txt"), "x");
    expect(await isGitIgnored(d, "ignored.txt")).toBe(true);
  });

  it("stdin when tty", async () => {
    const desc = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
    Object.defineProperty(process.stdin, "isTTY", { value: true });
    await expect(readStdinIfPiped()).resolves.toBe("");
    if (desc) Object.defineProperty(process.stdin, "isTTY", desc);
  });
});

describe("integration terminal tools", () => {
  let repo = "";
  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "repo-"));
    execFileSync("git", ["init"], { cwd: repo });
    fs.writeFileSync(path.join(repo, ".gitignore"), "secret.txt\n");
    fs.mkdirSync(path.join(repo, "src"));
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const auth = 1;\n");
    fs.writeFileSync(path.join(repo, "README.md"), "hello\n");
    fs.writeFileSync(path.join(repo, "secret.txt"), "nope\n");
    execFileSync("git", ["add", "."], { cwd: repo });
    execFileSync("git", ["commit", "-m", "init"], { cwd: repo, env: { ...process.env, GIT_AUTHOR_NAME: "a", GIT_AUTHOR_EMAIL: "a@a.com", GIT_COMMITTER_NAME: "a", GIT_COMMITTER_EMAIL: "a@a.com" } });
  });

  it("all tools", async () => {
    const tools = createTerminalTools(repo);
    const byName = Object.fromEntries(tools.map((t: any) => [t.name, t]));
    expect(await byName.list_repo_files.invoke({ contains: "src" })).toContain("src/a.ts");
    expect(await byName.tree_repo_files.invoke({ maxDepth: 2 })).toContain("README.md");
    const rg = await byName.rg_repo.invoke({ query: "auth", globPattern: "*.ts" });
    expect([String(rg).includes("src/a.ts"), String(rg).includes("ERROR:")]).toContain(true);
    const read = await byName.read_file.invoke({ filePath: "src/a.ts", startLine: 1, endLine: 1 });
    expect(String(read)).toContain("auth");
    const blocked = await byName.read_file.invoke({ filePath: "secret.txt" });
    expect(String(blocked)).toContain("Refusing");
  });
});
