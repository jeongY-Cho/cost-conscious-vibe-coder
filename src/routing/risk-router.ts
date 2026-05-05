import { getModelForTier, chooseModel } from "../models/model-tiers.js";
import { TaskRiskSchema, type TaskRisk } from "../schemas.js";

export async function classifyRisk(userTask: string, repoSummary: string, testOutput: string): Promise<TaskRisk> {
  const llm = getModelForTier("cheap-fast").withStructuredOutput(TaskRiskSchema);
  return llm.invoke([
    ["system", "Classify coding-task risk compactly. Output only structured JSON."],
    ["human", `Task: ${userTask}\nRepo summary: ${repoSummary || "(none)"}\nTest output: ${testOutput || "(none)"}`],
  ]);
}

export function selectTier(risk: TaskRisk) {
  return chooseModel(risk);
}
