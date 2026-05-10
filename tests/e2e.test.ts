import { describe, it, expect, vi } from "vitest";
import { runCli } from "../src/index.js";

const fakeGraphFactory = async () => ({
  invoke: async (s: any) => ({ ...s, selectedModel: "cheap-fast", risk: { filesTouchedEstimate: 0, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: true, testFailures: 0, userFacingCriticalPath: false, reasoning: "ok" }, contextScoutOutput: { relevantFiles: [], discoveredPatterns: [], terminalFindings: [], filesToAvoid: [], implementationHints: [], missingInformation: [] }, implementationOutput: "impl", finalAnswer: "done" }),
});

describe("e2e", () => {
  it("returns usage code when no task", async () => {
    const desc = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
    Object.defineProperty(process.stdin, "isTTY", { value: true });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await runCli([], fakeGraphFactory as any);
    expect(code).toBe(1);
    log.mockRestore();
    if (desc) Object.defineProperty(process.stdin, "isTTY", desc);
  });

  it("runs flow with task", async () => {
    const desc = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
    Object.defineProperty(process.stdin, "isTTY", { value: true });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await runCli(["build feature"], fakeGraphFactory as any);
    expect(code).toBe(0);
    expect(log.mock.calls.flat().join("\n")).toContain("Selected model tier");
    log.mockRestore();
    if (desc) Object.defineProperty(process.stdin, "isTTY", desc);
  });
});
