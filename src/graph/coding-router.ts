import { StateGraph, Annotation, END, START } from "@langchain/langgraph";
import { getModelForTier } from "../models/model-tiers.js";
import { classifyRisk, selectTier } from "../routing/risk-router.js";
import { createTerminalTools } from "../tools/terminal-tools.js";
import { CONTEXT_SCOUT_SYSTEM_PROMPT, IMPLEMENTATION_SYSTEM_PROMPT, REVIEW_SYSTEM_PROMPT } from "../prompts.js";
import { ContextScoutOutputSchema, FailureClassificationSchema } from "../schemas.js";

const GraphStateAnn = Annotation.Root({
  userTask: Annotation<string>, repoSummary: Annotation<string>, relevantFiles: Annotation<string[]>,
  stage: Annotation<any>, risk: Annotation<any>, selectedModel: Annotation<any>, contextScoutOutput: Annotation<any>,
  implementationOutput: Annotation<string>, reviewOutput: Annotation<string>, testOutput: Annotation<string>,
  failure: Annotation<any>, retryCount: Annotation<number>, finalAnswer: Annotation<string>, repoRoot: Annotation<string>, maxScoutToolCalls: Annotation<number>, modelOverrides: Annotation<any>,
});

export async function buildRouterGraph() {
  const classifyRiskNode = async (s: any) => {
    const risk = await classifyRisk(s.userTask, s.repoSummary, s.testOutput, s.modelOverrides);
    return { ...s, stage: "context_scout", risk, selectedModel: selectTier(risk) };
  };

  const contextScoutNode = async (s: any) => {
    const tools = createTerminalTools(s.repoRoot);
    const llm = getModelForTier("cheap-fast", s.modelOverrides).bindTools(tools);
    const msg = await llm.invoke([
      ["system", `${CONTEXT_SCOUT_SYSTEM_PROMPT} Use at most ${s.maxScoutToolCalls} tool calls. Return strict JSON matching ContextScoutOutputSchema.`],
      ["human", `Task: ${s.userTask}\nRepo summary: ${s.repoSummary || "(none)"}\nReturn smallest safe context bundle.`],
    ]);
    const text = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
    const out = ContextScoutOutputSchema.parse(JSON.parse(text));
    return { ...s, stage: "implementation", contextScoutOutput: out, relevantFiles: out.relevantFiles.map((f: any) => f.path) };
  };

  const implementationNode = async (s: any) => {
    const llm = getModelForTier(s.selectedModel ?? "cheap-fast", s.modelOverrides);
    const msg = await llm.invoke([
      ["system", IMPLEMENTATION_SYSTEM_PROMPT],
      ["human", `Task: ${s.userTask}\nRisk: ${JSON.stringify(s.risk)}\nScout: ${JSON.stringify(s.contextScoutOutput)}`],
    ]);
    return { ...s, stage: "review", implementationOutput: msg.content as string };
  };

  const reviewNode = async (s: any) => {
    const highRisk = s.risk && (s.risk.securitySensitive || s.risk.dataMigration || s.risk.architectureChange || s.risk.userFacingCriticalPath);
    const llm = getModelForTier(highRisk ? "frontier" : "cheap-fast", s.modelOverrides);
    const msg = await llm.invoke([["system", REVIEW_SYSTEM_PROMPT], ["human", s.implementationOutput]]);
    return { ...s, stage: "failure_classification", reviewOutput: msg.content as string };
  };

  const failureClassificationNode = async (s: any) => {
    const llm = getModelForTier("cheap-fast", s.modelOverrides).withStructuredOutput(FailureClassificationSchema);
    const failure = await llm.invoke([["system", "Classify review result. JSON only."], ["human", s.reviewOutput]]);
    return { ...s, failure };
  };

  const retryCheapNode = async (s: any) => ({ ...s, retryCount: s.retryCount + 1, selectedModel: "cheap-fast", stage: "implementation" });
  const escalateNode = async (s: any) => ({ ...s, retryCount: s.retryCount + 1, selectedModel: "frontier", stage: "implementation" });
  const doneNode = async (s: any) => ({ ...s, stage: "done", finalAnswer: s.reviewOutput });

  const graph = new StateGraph(GraphStateAnn)
    .addNode("classifyRiskNode", classifyRiskNode)
    .addNode("contextScoutNode", contextScoutNode)
    .addNode("implementationNode", implementationNode)
    .addNode("reviewNode", reviewNode)
    .addNode("failureClassificationNode", failureClassificationNode)
    .addNode("retryCheapNode", retryCheapNode)
    .addNode("escalateNode", escalateNode)
    .addNode("doneNode", doneNode)
    .addEdge(START, "classifyRiskNode")
    .addEdge("classifyRiskNode", "contextScoutNode")
    .addEdge("contextScoutNode", "implementationNode")
    .addEdge("implementationNode", "reviewNode")
    .addEdge("reviewNode", "failureClassificationNode")
    .addConditionalEdges("failureClassificationNode", (s: any) => {
      if (!s.failure || s.failure.class === "no_failure") return "doneNode";
      if (s.retryCount >= 2 || s.failure.shouldEscalate || s.failure.class === "architectural_mismatch" || s.failure.class === "unknown") return "escalateNode";
      return "retryCheapNode";
    }, { doneNode: "doneNode", retryCheapNode: "retryCheapNode", escalateNode: "escalateNode" })
    .addEdge("retryCheapNode", "implementationNode")
    .addEdge("escalateNode", "implementationNode")
    .addEdge("doneNode", END);

  return graph.compile();
}
