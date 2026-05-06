import { describe, it, expect, vi } from "vitest";

vi.mock("../src/models/model-tiers.js", () => ({
  getModelForTier: vi.fn((tier: string) => ({
    bindTools: () => ({ invoke: async () => ({ content: JSON.stringify({ relevantFiles: [], discoveredPatterns: [], terminalFindings: [], filesToAvoid: [], implementationHints: [], missingInformation: [] }) }) }),
    withStructuredOutput: () => ({ invoke: async () => ({ class: "no_failure", likelyFiles: [], shouldEscalate: false, reasoning: "ok", filesTouchedEstimate: 1, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: true, testFailures: 0, userFacingCriticalPath: false }) }),
    invoke: async () => ({ content: "ok" }),
  })),
  chooseModel: vi.fn(() => "mid"),
}));
vi.mock("../src/tools/terminal-tools.js", () => ({ createTerminalTools: vi.fn(() => []) }));

import { buildRouterGraph } from "../src/graph/coding-router.js";
import { classifyRisk, selectTier } from "../src/routing/risk-router.js";

describe("risk router", () => {
  it("classify + select", async () => {
    const r = await classifyRisk("t", "", "", {});
    expect(r.filesTouchedEstimate).toBe(1);
    expect(selectTier(r as any)).toBe("mid");
  });
});

describe("graph", () => {
  it("runs to done", async () => {
    const app = await buildRouterGraph();
    const out: any = await app.invoke({ userTask: "task", repoSummary: "", relevantFiles: [], stage: "planning", risk: null, selectedModel: null, contextScoutOutput: null, implementationOutput: "", reviewOutput: "", testOutput: "", failure: null, retryCount: 0, finalAnswer: "", repoRoot: process.cwd(), maxScoutToolCalls: 8, modelOverrides: {} });
    expect(out.stage).toBe("done");
  });
});
