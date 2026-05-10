import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

const execFileAsync = promisify(execFile);
const DEFAULT_OPTS = { timeout: 8000, maxBuffer: 1024 * 1024 };

async function run(repoRoot: string, cmd: string, args: string[]) {
  const { stdout } = await execFileAsync(cmd, args, { cwd: repoRoot, ...DEFAULT_OPTS });
  return stdout.trim();
}

async function gitTrackedAndUntracked(repoRoot: string): Promise<string[]> {
  const [a, b] = await Promise.all([
    run(repoRoot, "git", ["ls-files"]),
    run(repoRoot, "git", ["ls-files", "--others", "--exclude-standard"]),
  ]);
  return Array.from(new Set([...a.split("\n"), ...b.split("\n")].filter(Boolean)));
}

export function isPathInsideRepo(repoRoot: string, filePath: string): boolean {
  const resolved = path.resolve(repoRoot, filePath);
  const rel = path.relative(repoRoot, resolved);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export async function isGitIgnored(repoRoot: string, filePath: string): Promise<boolean> {
  try {
    await execFileAsync("git", ["check-ignore", "-q", filePath], { cwd: repoRoot, ...DEFAULT_OPTS });
    return true;
  } catch {
    return false;
  }
}

export function createTerminalTools(repoRoot: string) {
  const treeRepoFiles = tool(async ({ maxDepth = 3 }) => {
    const files = await gitTrackedAndUntracked(repoRoot);
    return files.filter((f) => f.split("/").length <= maxDepth + 1).join("\n");
  }, { name: "tree_repo_files", schema: z.object({ maxDepth: z.number().int().min(1).max(8).optional() }) });

  const listRepoFiles = tool(async ({ contains }) => {
    const files = await gitTrackedAndUntracked(repoRoot);
    return files.filter((f) => !contains || f.toLowerCase().includes(contains.toLowerCase())).slice(0, 200).join("\n");
  }, { name: "list_repo_files", schema: z.object({ contains: z.string().optional() }) });

  const rgRepo = tool(async ({ query, globPattern = "*.{ts,tsx,js,jsx,json,md,css,scss,sql}", maxResults = 40, contextLines = 1, caseSensitive = false }) => {
    try {
      return await run(repoRoot, "rg", ["--line-number", "--glob", globPattern, "--max-count", String(maxResults), "-C", String(contextLines), ...(caseSensitive ? [] : ["-i"]), query]);
    } catch (err: any) {
      if (`${err}`.includes("ENOENT")) return "ERROR: ripgrep (rg) is not installed. Please install ripgrep.";
      if (err?.code === 1) return "";
      return `ERROR: rg_repo failed: ${err.message ?? String(err)}`;
    }
  }, { name: "rg_repo", schema: z.object({ query: z.string(), globPattern: z.string().optional(), maxResults: z.number().int().min(1).max(200).optional(), contextLines: z.number().int().min(0).max(5).optional(), caseSensitive: z.boolean().optional() }) });

  const readFile = tool(async ({ filePath, startLine = 1, endLine = 120, maxChars = 8000 }) => {
    if (!isPathInsideRepo(repoRoot, filePath)) return "ERROR: Path must be inside repository root.";
    if (await isGitIgnored(repoRoot, filePath)) return "ERROR: Refusing to read ignored file.";
    const output = await run(repoRoot, "sed", ["-n", `${startLine},${endLine}p`, filePath]);
    return output.slice(0, maxChars);
  }, { name: "read_file", schema: z.object({ filePath: z.string(), startLine: z.number().int().min(1).optional(), endLine: z.number().int().min(1).optional(), maxChars: z.number().int().min(200).max(20000).optional() }) });

  return [treeRepoFiles, listRepoFiles, rgRepo, readFile];
}
