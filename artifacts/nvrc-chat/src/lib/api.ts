import {
  NVIDIA_POLL_BASE, NVIDIA_POLL_INTERVAL, NVIDIA_POLL_TIMEOUT,
  KIMI_DIRECT_ID, DEEPSEEK_R1_ID, KIMI_NIM_THINKING_ID, KIMI_NIM_INSTRUCT_ID,
  type ModelConfig,
} from "./models";
import type { GenerationConfig } from "../db";
import { parseStops } from "./utils";

export interface BuildParams {
  messages: { role: string; content: string }[];
  maxTokens: number;
  temperature?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  responseFormat?: string;
  stop?: string | string[];
  stream?: boolean;
  thinkingEnabled?: boolean;
}

export function buildNvidiaPayload(model: ModelConfig, p: BuildParams): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: model.id,
    messages: p.messages,
    max_tokens: Math.min(p.maxTokens, model.maxOutputTokens),
  };
  if (p.stream)               body.stream            = true;
  if (p.stop != null)         body.stop              = p.stop;
  if (p.temperature != null)  body.temperature       = p.temperature;
  if (p.topP != null)         body.top_p             = p.topP;
  if (p.frequencyPenalty != null) body.frequency_penalty = p.frequencyPenalty;
  if (p.presencePenalty != null)  body.presence_penalty  = p.presencePenalty;
  if (model.supportsResponseFormat && p.responseFormat === "json")
    body.response_format = { type: "json_object" };
  return body;
}

function buildDeepSeekPayload(model: ModelConfig, p: BuildParams): Record<string, unknown> {
  return {
    model: model.id,
    messages: p.messages,
    max_tokens: Math.min(p.maxTokens, model.maxOutputTokens),
    temperature: 1, top_p: 1,
    ...(p.stream ? { stream: true } : {}),
    ...(p.stop != null ? { stop: p.stop } : {}),
  };
}

function buildMoonshotPayload(model: ModelConfig, p: BuildParams): Record<string, unknown> {
  const thinking = !!p.thinkingEnabled;
  return {
    model: model.id,
    messages: p.messages,
    max_tokens: Math.min(p.maxTokens, model.maxOutputTokens),
    temperature: thinking ? 1 : 0.6,
    top_p: 0.95,
    thinking: { type: thinking ? "enabled" : "disabled" },
    ...(p.stream ? { stream: true } : {}),
    ...(p.stop != null ? { stop: p.stop } : {}),
  };
}

export function buildPayload(model: ModelConfig, p: BuildParams): Record<string, unknown> {
  if (model.provider === "deepseek") return buildDeepSeekPayload(model, p);
  if (model.provider === "moonshot") return buildMoonshotPayload(model, p);
  return buildNvidiaPayload(model, p);
}

async function pollNvidiaResult(reqId: string, apiKey: string, signal?: AbortSignal): Promise<Response> {
  const url = `${NVIDIA_POLL_BASE}/${reqId}`;
  const start = Date.now();
  while (Date.now() - start < NVIDIA_POLL_TIMEOUT) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    await new Promise((r) => setTimeout(r, NVIDIA_POLL_INTERVAL));
    const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` }, signal });
    if (res.status === 200) return res;
    if (res.status === 202) continue;
    const body = await res.json().catch(() => ({}));
    throw new Error(`NVIDIA polling error ${res.status}: ${body?.detail || body?.message || "unknown"}`);
  }
  throw new Error(`NVIDIA polling timeout after ${NVIDIA_POLL_TIMEOUT / 1000}s`);
}

export async function executeRequest(
  model: ModelConfig, apiKey: string, payload: unknown, signal?: AbortSignal
): Promise<Response> {
  const res = await fetch(model.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    signal,
    body: JSON.stringify(payload),
  });
  if (model.provider === "nvidia" && res.status === 202) {
    const reqId = res.headers.get("NVCF-ReqId");
    if (!reqId) throw new Error("NVIDIA 202 without NVCF-ReqId header");
    return pollNvidiaResult(reqId, apiKey, signal);
  }
  return res;
}

export interface StreamCallbacks {
  onStart?: () => void;
  onToken?: (token: string, full: string) => void;
  onDone?: (full: string) => void;
}

export async function streamResponse(
  res: Response, { onStart, onToken, onDone }: StreamCallbacks = {}
): Promise<string | null> {
  const reader = res.body?.getReader?.();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let buffer = ""; let full = "";
  onStart?.();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() || "";
      for (const part of parts) {
        const dataLines = part.split("\n")
          .map((l) => l.trim()).filter((l) => l.startsWith("data:"))
          .map((l) => l.replace(/^data:\s*/, ""));
        for (const raw of dataLines) {
          if (raw === "[DONE]") { reader.cancel(); onDone?.(full); return full || null; }
          try {
            const json = JSON.parse(raw);
            const token = json.choices?.[0]?.delta?.content || null;
            if (token) { full += token; onToken?.(token, full); }
          } catch { /* skip */ }
        }
      }
    }
  } finally { reader.cancel().catch(() => {}); }
  onDone?.(full);
  return full || null;
}

export function extractContent(data: unknown): string | null {
  const d = data as { choices?: { message?: { content?: string }; delta?: { content?: string } }[] };
  const choice = d?.choices?.[0];
  if (!choice) return null;
  const msg = choice.message || choice.delta || {};
  const content = msg.content;
  return content && content.trim() ? content : null;
}

export function categorizeError(status: number, body: unknown, model: ModelConfig, mode = ""): string {
  const prov = model.providerLabel;
  const modeStr = mode ? ` (${mode})` : "";
  const b = body as { error?: { message?: string }; detail?: string; message?: string };
  const detail = b?.error?.message || b?.detail || b?.message || "";
  if (status === 401) return `⚠ ${prov} API key invalid or expired`;
  if (status === 402) return `⚠ ${prov} billing required`;
  if (status === 403) return `⚠ ${prov} access denied for this model`;
  if (status === 429) return `⚠ Rate limit reached at ${prov}${modeStr} — please wait`;
  if (status === 503) return `⚠ ${prov} model unavailable${modeStr} — try another model`;
  if (status === 400) return `⚠ Request rejected by ${prov}${modeStr}: ${detail || "invalid parameters"}`;
  return `⚠ ${prov} API error ${status}${modeStr}: ${detail || "unknown"}`;
}

export function getEffectiveParams(
  model: ModelConfig, gen: GenerationConfig, inputText: string
): { temperature: number | undefined; topP: number | undefined; frequencyPenalty: number | undefined; presencePenalty: number | undefined } {
  if (!model.supportsCustomSampling) return { temperature: undefined, topP: undefined, frequencyPenalty: undefined, presencePenalty: undefined };
  if (model.id === KIMI_DIRECT_ID || model.id === DEEPSEEK_R1_ID)
    return { temperature: undefined, topP: undefined, frequencyPenalty: undefined, presencePenalty: undefined };
  return {
    temperature: gen.temperature,
    topP: gen.topP,
    frequencyPenalty: gen.frequencyPenalty,
    presencePenalty: gen.presencePenalty,
  };
}

export function getThinkingEnabled(model: ModelConfig, gen: GenerationConfig): boolean {
  if (model.alwaysThinking) return true;
  if (model.supportsThinkingParam) return !!gen.thinkingEnabled;
  if (model.thinkingSwapPair) return model.id === model.thinkingSwapPair.on;
  return false;
}

export function makeStopFromText(stopText: string) {
  return parseStops(stopText);
}

export { KIMI_NIM_THINKING_ID, KIMI_NIM_INSTRUCT_ID };
