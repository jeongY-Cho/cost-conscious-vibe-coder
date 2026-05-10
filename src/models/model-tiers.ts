import { ChatOpenAI } from "@langchain/openai";
import type { ModelTier } from "../schemas.js";

export type ModelOverrides = { cheap?: string; mid?: string; frontier?: string };

export function chooseModel(task: { securitySensitive: boolean; dataMigration: boolean; architectureChange: boolean; userFacingCriticalPath: boolean; filesTouchedEstimate: number; testFailures: number; followsExistingPattern: boolean; }): ModelTier {
  let score = 0;
  if (task.securitySensitive) score += 4;
  if (task.dataMigration) score += 3;
  if (task.architectureChange) score += 4;
  if (task.userFacingCriticalPath) score += 2;
  if (task.filesTouchedEstimate > 8) score += 2;
  if (task.testFailures >= 2) score += 3;
  if (task.followsExistingPattern) score -= 3;
  if (score <= 1) return "cheap-fast";
  if (score <= 5) return "mid";
  return "frontier";
}

export function resolveModelName(tier: ModelTier, overrides: ModelOverrides = {}): string {
  if (tier === "cheap-fast") return overrides.cheap || process.env.CHEAP_MODEL || "gpt-5-mini";
  if (tier === "mid") return overrides.mid || process.env.MID_MODEL || "gpt-5-mini";
  return overrides.frontier || process.env.FRONTIER_MODEL || "gpt-5";
}

export function getModelForTier(tier: ModelTier, overrides: ModelOverrides = {}): ChatOpenAI {
  const maxTokens = tier === "cheap-fast" ? 500 : tier === "mid" ? 1200 : 2200;
  return new ChatOpenAI({ model: resolveModelName(tier, overrides), temperature: 0, maxTokens });
}
