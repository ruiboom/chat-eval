import { LLMProvider, LLMProviderConfig } from "./types";
import { AnthropicProvider } from "./anthropic";
import { MockProvider } from "./mock";

const providers: Record<
  string,
  new (config: LLMProviderConfig) => LLMProvider
> = {
  anthropic: AnthropicProvider,
  mock: MockProvider,
};

let currentProvider: LLMProvider | null = null;

export function createProvider(config: LLMProviderConfig): LLMProvider {
  const ProviderClass = providers[config.provider];
  if (!ProviderClass) {
    throw new Error(
      `Unknown LLM provider: ${config.provider}. Available: ${Object.keys(providers).join(", ")}`
    );
  }
  currentProvider = new ProviderClass(config);
  return currentProvider;
}

export function getProvider(): LLMProvider {
  if (!currentProvider) {
    currentProvider = new AnthropicProvider({
      provider: "anthropic",
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.LLM_MODEL || "claude-sonnet-4-5-20250929",
    });
  }
  return currentProvider;
}
