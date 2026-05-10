import { describe, it, expect } from "vitest";
import { chooseModel } from "../src/models/model-tiers.js";
import { isPathInsideRepo } from "../src/tools/terminal-tools.js";

describe("chooseModel", () => {
  it("picks cheap-fast for low risk", () => {
    expect(chooseModel({ filesTouchedEstimate: 2, securitySensitive: false, dataMigration: false, architectureChange: false, followsExistingPattern: true, testFailures: 0, userFacingCriticalPath: false })).toBe("cheap-fast");
  });

  it("picks frontier for high risk", () => {
    expect(chooseModel({ filesTouchedEstimate: 12, securitySensitive: true, dataMigration: false, architectureChange: true, followsExistingPattern: false, testFailures: 2, userFacingCriticalPath: true })).toBe("frontier");
  });
});

describe("path safety", () => {
  it("keeps reads inside repo", () => {
    const root = "/tmp/repo";
    expect(isPathInsideRepo(root, "src/index.ts")).toBe(true);
    expect(isPathInsideRepo(root, "../etc/passwd")).toBe(false);
  });
});
