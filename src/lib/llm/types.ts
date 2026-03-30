export interface LLMJudgeRequest {
  systemPrompt: string;
  userMessage: string;
  maxTokens?: number;
  temperature?: number;
}

export interface LLMJudgeResponse {
  rawContent: string;
  score: number;
  rawScore: string;
  commentary: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
  };
  latencyMs: number;
}

export interface LLMProvider {
  readonly id: string;
  readonly name: string;
  judge(request: LLMJudgeRequest): Promise<LLMJudgeResponse>;
  validateConfig(): Promise<boolean>;
}

export interface LLMProviderConfig {
  provider: "anthropic" | "mock";
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}
