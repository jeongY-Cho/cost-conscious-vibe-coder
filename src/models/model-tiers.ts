import { ChatOpenAI } from "@langchain/openai";
import type { ModelTier } from "../schemas.js";

export function chooseModel(task: {
  securitySensitive: boolean;
  dataMigration: boolean;
  architectureChange: boolean;
  userFacingCriticalPath: boolean;
  filesTouchedEstimate: number;
  testFailures: number;
  followsExistingPattern: boolean;
}): ModelTier {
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

export function getModelForTier(tier: ModelTier): ChatOpenAI {
  const model =
    tier === "cheap-fast"
      ? process.env.CHEAP_MODEL || "gpt-5-mini"
      : tier === "mid"
        ? process.env.MID_MODEL || "gpt-5-mini"
        : process.env.FRONTIER_MODEL || "gpt-5";
  const maxTokens = tier === "cheap-fast" ? 500 : tier === "mid" ? 1200 : 2200;
  return new ChatOpenAI({ model, temperature: 0, maxTokens });
}
