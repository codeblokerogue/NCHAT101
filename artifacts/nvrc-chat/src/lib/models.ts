export type PromptStyle = "xml" | "cot" | "plain" | "json";
export type Provider = "nvidia" | "deepseek" | "moonshot";

export interface ModelConfig {
  id: string;
  name: string;
  tag: string;
  rp: number;
  provider: Provider;
  providerLabel: string;
  apiUrl: string;
  apiKeyStorageKey: string;
  apiKeyPlaceholder: string;
  supportsStreaming: boolean;
  supportsThinkingParam: boolean;
  supportsCustomSampling: boolean;
  supportsResponseFormat: boolean;
  alwaysThinking: boolean;
  maxOutputTokens: number;
  thinkingSwapPair?: { off: string; on: string };
  promptStyle: PromptStyle;
  defaultTemp: number;
}

const NVIDIA_API_URL = "/nim-api/v1/chat/completions";
const DEEPSEEK_API_URL = "/deepseek-api/chat/completions";
const MOONSHOT_API_URL = "/moonshot-api/v1/chat/completions";

export const NVIDIA_POLL_BASE = "/nim-poll/v2/nvcf/pexec/status";
export const NVIDIA_POLL_INTERVAL = 1500;
export const NVIDIA_POLL_TIMEOUT = 120000;

export const KIMI_NIM_INSTRUCT_ID = "moonshotai/kimi-k2-instruct";
export const KIMI_NIM_THINKING_ID = "moonshotai/kimi-k2-thinking";
export const KIMI_DIRECT_ID = "kimi-k2.5";
export const DEEPSEEK_R1_ID = "deepseek-reasoner";

export const DEFAULT_MODEL = "meta/llama-4-maverick-17b-128e-instruct";
export const WA_MODEL_ID = "meta/llama-3.3-70b-instruct";

const nim = (extra: Partial<ModelConfig> = {}): Partial<ModelConfig> => ({
  provider: "nvidia",
  providerLabel: "NVIDIA",
  apiUrl: NVIDIA_API_URL,
  apiKeyStorageKey: "apikey:nvidia",
  apiKeyPlaceholder: "nvapi-...",
  supportsStreaming: true,
  supportsThinkingParam: false,
  supportsCustomSampling: true,
  supportsResponseFormat: true,
  alwaysThinking: false,
  maxOutputTokens: 4096,
  promptStyle: "xml",
  defaultTemp: 0.78,
  ...extra,
});

export const MODELS: ModelConfig[] = [
  { id: "meta/llama-4-maverick-17b-128e-instruct", name: "Llama 4 Maverick 🧠", tag: "llama4", rp: 5, ...nim() } as ModelConfig,
  { id: "meta/llama-4-scout-17b-16e-instruct", name: "Llama 4 Scout", tag: "llama4s", rp: 4, ...nim() } as ModelConfig,
  { id: "meta/llama-3.3-70b-instruct", name: "Llama 3.3 70B 🧠", tag: "llama33", rp: 5, ...nim() } as ModelConfig,
  { id: "meta/llama-3.1-70b-instruct", name: "Llama 3.1 70B", tag: "llama70", rp: 4, ...nim() } as ModelConfig,
  { id: "deepseek-ai/deepseek-v3.2", name: "DeepSeek V3.2", tag: "dsv32", rp: 5, ...nim({ promptStyle: "cot", defaultTemp: 1.0 }) } as ModelConfig,
  { id: "qwen/qwen3-coder-480b-a35b-instruct", name: "Qwen3 Coder 480B", tag: "qwen3c", rp: 5, ...nim() } as ModelConfig,
  { id: "qwen/qwen3-235b-a22b", name: "Qwen3 235B-A22B 🧠", tag: "qwen3", rp: 5, ...nim() } as ModelConfig,
  { id: "minimaxai/minimax-m2.7", name: "MiniMax M2.7 230B", tag: "m27", rp: 5, ...nim() } as ModelConfig,
  { id: "deepseek-ai/deepseek-v4-flash", name: "DeepSeek V4 Flash ⚡", tag: "dsv4f", rp: 5, ...nim({ promptStyle: "cot", defaultTemp: 1.0 }) } as ModelConfig,
  { id: "nvidia/nemotron-3-nano-30b-a3b", name: "Nemotron 3 Nano 30B", tag: "nano30", rp: 3, ...nim({ promptStyle: "json", defaultTemp: 0.75 }) } as ModelConfig,
  { id: "nvidia/nemotron-3-super-120b-a12b", name: "Nemotron 3 Super 120B 🧠", tag: "super120", rp: 5, ...nim({ promptStyle: "json", defaultTemp: 0.75 }) } as ModelConfig,
  { id: "mistralai/mistral-large-3-675b-instruct-2512", name: "Mistral Large 3 675B", tag: "mlarge3", rp: 4, ...nim({ supportsStreaming: false }) } as ModelConfig,
  { id: "mistralai/mistral-small-3.1-24b-instruct-2503", name: "Mistral Small 3.1", tag: "msmall31", rp: 3, ...nim({ supportsStreaming: false }) } as ModelConfig,
  {
    id: KIMI_NIM_INSTRUCT_ID, name: "Kimi K2 Instruct", tag: "kiminim", rp: 5,
    ...nim({ promptStyle: "plain", defaultTemp: 0.60 }),
    thinkingSwapPair: { off: KIMI_NIM_INSTRUCT_ID, on: KIMI_NIM_THINKING_ID },
  } as ModelConfig,
  { id: "moonshotai/kimi-k2-instruct-0905", name: "Kimi K2 Instruct 0905", tag: "kimi0905", rp: 5, ...nim({ promptStyle: "plain", defaultTemp: 0.60 }) } as ModelConfig,
  {
    id: KIMI_NIM_THINKING_ID, name: "Kimi K2 Thinking", tag: "kimithink", rp: 4,
    ...nim({ promptStyle: "plain", defaultTemp: 0.60 }),
    thinkingSwapPair: { off: KIMI_NIM_INSTRUCT_ID, on: KIMI_NIM_THINKING_ID },
  } as ModelConfig,
  { id: "z-ai/glm-5.1", name: "GLM 5.1 ✦", tag: "glm51", rp: 4, ...nim() } as ModelConfig,
  { id: "z-ai/glm-4-7b", name: "GLM 4 7B", tag: "glm47", rp: 3, ...nim() } as ModelConfig,
  { id: "google/gemma-3-27b-it", name: "Gemma 3 27B", tag: "gemma27", rp: 3, ...nim({ maxOutputTokens: 2048 }) } as ModelConfig,
  {
    id: KIMI_DIRECT_ID, name: "Kimi 2.5 Direct", tag: "kimi25", rp: 5,
    provider: "moonshot", providerLabel: "KIMI",
    apiUrl: MOONSHOT_API_URL,
    apiKeyStorageKey: "apikey:moonshot",
    apiKeyPlaceholder: "sk-...",
    supportsStreaming: true,
    supportsThinkingParam: true,
    supportsCustomSampling: false,
    supportsResponseFormat: false,
    alwaysThinking: false,
    maxOutputTokens: 16384,
    promptStyle: "plain",
    defaultTemp: 0.60,
  } as ModelConfig,
];

export const MODEL_MAP = new Map(MODELS.map((m) => [m.id, m]));
export const VALID_MODEL_IDS = new Set(MODELS.map((m) => m.id));

export const getModel = (id: string): ModelConfig =>
  MODEL_MAP.get(id) || MODELS[0];

export const getProviderKey = (
  model: ModelConfig,
  keys: { nvidia: string; deepseek: string; moonshot: string }
): string => {
  if (model.provider === "moonshot") return keys.moonshot;
  if (model.provider === "deepseek") return keys.deepseek;
  return keys.nvidia;
};

export const getEffectiveThinking = (model: ModelConfig, thinkingEnabled: boolean): boolean => {
  if (model.alwaysThinking) return true;
  if (model.supportsThinkingParam) return thinkingEnabled;
  if (model.thinkingSwapPair) return model.id === model.thinkingSwapPair.on;
  return false;
};
