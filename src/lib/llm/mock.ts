import {
  LLMProvider,
  LLMJudgeRequest,
  LLMJudgeResponse,
  LLMProviderConfig,
} from "./types";
import { parseJudgeResponse } from "../evaluation/score-parser";

export class MockProvider implements LLMProvider {
  readonly id = "mock";
  readonly name = "Mock Provider";

  private seed: number;

  constructor(_config: LLMProviderConfig) {
    this.seed = 42;
  }

  private nextRandom(): number {
    // Simple deterministic PRNG
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return (this.seed % 100) / 100;
  }

  async judge(request: LLMJudgeRequest): Promise<LLMJudgeResponse> {
    const startTime = Date.now();

    // Simulate latency
    await new Promise((resolve) =>
      setTimeout(resolve, 100 + Math.random() * 200)
    );

    const score = Math.round(this.nextRandom() * 10);
    const rawContent = `SCORE: ${score}\nCOMMENTARY: Mock evaluation for testing. The chat was assessed on the provided criteria. Score: ${score}/10. ${request.userMessage.slice(0, 50)}...`;

    const parsed = parseJudgeResponse(rawContent);

    return {
      rawContent,
      score: parsed.score,
      rawScore: parsed.rawScore,
      commentary: parsed.commentary,
      usage: {
        promptTokens: request.systemPrompt.length + request.userMessage.length,
        completionTokens: rawContent.length,
      },
      latencyMs: Date.now() - startTime,
    };
  }

  async validateConfig(): Promise<boolean> {
    return true;
  }
}
