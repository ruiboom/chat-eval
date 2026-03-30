import Anthropic from "@anthropic-ai/sdk";
import {
  LLMProvider,
  LLMJudgeRequest,
  LLMJudgeResponse,
  LLMProviderConfig,
} from "./types";
import { parseJudgeResponse } from "../evaluation/score-parser";

export class AnthropicProvider implements LLMProvider {
  readonly id = "anthropic";
  readonly name = "Anthropic Claude";

  private client: Anthropic;
  private model: string;

  constructor(config: LLMProviderConfig) {
    this.client = new Anthropic({
      apiKey: config.apiKey || process.env.ANTHROPIC_API_KEY,
      ...(config.baseUrl && { baseURL: config.baseUrl }),
    });
    this.model = config.model || "claude-sonnet-4-5-20250929";
  }

  async judge(request: LLMJudgeRequest): Promise<LLMJudgeResponse> {
    const startTime = Date.now();

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: request.maxTokens || 1024,
      temperature: request.temperature ?? 0.0,
      system: request.systemPrompt,
      messages: [{ role: "user", content: request.userMessage }],
    });

    const latencyMs = Date.now() - startTime;
    const rawContent = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n");

    const parsed = parseJudgeResponse(rawContent);

    return {
      rawContent,
      score: parsed.score,
      rawScore: parsed.rawScore,
      commentary: parsed.commentary,
      usage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
      },
      latencyMs,
    };
  }

  async validateConfig(): Promise<boolean> {
    await this.client.messages.create({
      model: this.model,
      max_tokens: 10,
      messages: [{ role: "user", content: "ping" }],
    });
    return true;
  }
}
