import { z } from "zod";

export const TaskRiskSchema = z.object({
  filesTouchedEstimate: z.number().int().min(0),
  securitySensitive: z.boolean(),
  dataMigration: z.boolean(),
  architectureChange: z.boolean(),
  followsExistingPattern: z.boolean(),
  testFailures: z.number().int().min(0),
  userFacingCriticalPath: z.boolean(),
  reasoning: z.string(),
});

export const ContextScoutOutputSchema = z.object({
  relevantFiles: z.array(z.object({ path: z.string(), reason: z.string(), priority: z.enum(["must_read", "maybe_read", "avoid"]) })),
  discoveredPatterns: z.array(z.string()),
  terminalFindings: z.array(z.string()),
  filesToAvoid: z.array(z.string()),
  implementationHints: z.array(z.string()),
  missingInformation: z.array(z.string()),
});

export const FailureClassificationSchema = z.object({
  class: z.enum(["syntax_type_import_error", "missing_test_update", "simple_logic_bug", "architectural_mismatch", "unknown", "no_failure"]),
  likelyFiles: z.array(z.string()),
  shouldEscalate: z.boolean(),
  reasoning: z.string(),
});

export const RouterOptionsSchema = z.object({
  repoRoot: z.string().default(process.cwd()),
  repoSummaryPath: z.string().optional(),
  testOutputPath: z.string().optional(),
  maxScoutToolCalls: z.number().int().min(1).max(24).default(8),
  modelOverrides: z.object({
    cheap: z.string().optional(),
    mid: z.string().optional(),
    frontier: z.string().optional(),
  }).default({}),
});

export type TaskRisk = z.infer<typeof TaskRiskSchema>;
export type ContextScoutOutput = z.infer<typeof ContextScoutOutputSchema>;
export type FailureClassification = z.infer<typeof FailureClassificationSchema>;
export type RouterOptions = z.infer<typeof RouterOptionsSchema>;
export type Stage = "planning" | "context_scout" | "implementation" | "failure_classification" | "review" | "done";
export type ModelTier = "cheap-fast" | "mid" | "frontier";

export type GraphState = {
  userTask: string;
  repoSummary: string;
  relevantFiles: string[];
  stage: Stage;
  risk: TaskRisk | null;
  selectedModel: ModelTier | null;
  contextScoutOutput: ContextScoutOutput | null;
  implementationOutput: string;
  reviewOutput: string;
  testOutput: string;
  failure: FailureClassification | null;
  retryCount: number;
  finalAnswer: string;
  repoRoot: string;
  maxScoutToolCalls: number;
  modelOverrides: RouterOptions["modelOverrides"];
};
