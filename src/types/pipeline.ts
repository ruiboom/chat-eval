/** Complete pipeline definition stored as JSON in the pipelines table */
export interface PipelineDefinition {
  nodes: PipelineNode[];
  edges: PipelineEdge[];
}

interface PipelineNodeBase {
  id: string;
  position: { x: number; y: number };
  label: string;
}

/** Fixed start node — every pipeline has exactly one */
export interface StartNode extends PipelineNodeBase {
  type: "start";
}

/** Judge node that evaluates a chat using an LLM prompt */
export interface JudgeNode extends PipelineNodeBase {
  type: "judge";
  data: {
    /** Prompt template. Supports {{chat_transcript}}, {{expected_output}}, and {{metadata}} */
    judgePrompt: string;
    scoringCriteria: ScoringCriteria;
    modelOverride?: string;
    temperature?: number;
    maxTokens?: number;
  };
}

/** Classify node — assigns a classification and can pass through to more stages */
export interface ClassifyNode extends PipelineNodeBase {
  type: "classify";
  data: {
    classification: "good" | "neutral" | "poor";
  };
}

/** Terminal end node — marks the end of a pipeline path */
export interface EndNode extends PipelineNodeBase {
  type: "end";
}

// ============================================================
// DEEPEVAL NODE TYPES
// ============================================================

/** Available DeepEval metric types */
export type DeepEvalMetricType =
  | "answer_relevancy"
  | "faithfulness"
  | "hallucination"
  | "bias"
  | "toxicity"
  | "g_eval"
  | "conversation_completeness"
  | "conversation_relevancy"
  | "role_adherence"
  | "knowledge_retention"
  | "summarization";

/** Source mapping for a test case field */
export type FieldSource =
  | "last_user_message"
  | "last_assistant_message"
  | "full_transcript"
  | "metadata_expected_output"
  | { metadataField: string };

/** How to map chat data fields to DeepEval LLMTestCase fields */
export interface DeepEvalFieldMapping {
  input: FieldSource;
  actualOutput: FieldSource;
  expectedOutput?: FieldSource;
  retrievalContext?: { metadataField: string };
}

/** Configuration for a single metric within a DeepEval node */
export interface DeepEvalMetricConfig {
  type: DeepEvalMetricType;
  threshold: number; // 0.0 - 1.0
  weight: number; // Relative weight for weighted aggregation (default 1.0)
  /** Only for g_eval: custom evaluation criteria */
  gevalCriteria?: string;
  /** Only for g_eval: custom evaluation steps */
  gevalSteps?: string[];
}

/** Score aggregation strategy */
export type ScoreAggregation = "average" | "min" | "max" | "weighted";

/** Whether to use single-turn or conversational test case */
export type TestCaseMode = "single_turn" | "conversational";

/** DeepEval node that evaluates chats using the DeepEval Python library */
export interface DeepEvalNode extends PipelineNodeBase {
  type: "deepeval";
  data: {
    metrics: DeepEvalMetricConfig[];
    fieldMapping: DeepEvalFieldMapping;
    aggregation: ScoreAggregation;
    testCaseMode: TestCaseMode;
    /** LLM model for DeepEval metrics (default: gpt-4o) */
    modelOverride?: string;
  };
}

export type PipelineNode = StartNode | JudgeNode | ClassifyNode | EndNode | DeepEvalNode;

/** Edge connecting two nodes with an optional routing condition */
export interface PipelineEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  condition?: EdgeCondition;
}

/** When this edge is followed, based on the source node's score */
export interface EdgeCondition {
  operator: ">=" | ">" | "<=" | "<" | "between" | "default";
  value?: number; // 0.0 - 1.0 threshold
  valueTo?: number; // upper bound for "between"
}

/** How the judge prompt should instruct scoring */
export interface ScoringCriteria {
  scaleDescription: string; // e.g. "1-10"
  scaleMin: number;
  scaleMax: number;
  rubric: RubricItem[];
}

export interface RubricItem {
  scoreRange: string; // e.g. "1-3", "4-6", "7-10"
  label: string; // e.g. "Poor", "Acceptable", "Excellent"
  description: string;
}
