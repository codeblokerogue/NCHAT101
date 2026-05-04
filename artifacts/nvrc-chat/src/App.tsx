import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  saveChat,
  deleteChatFromDB,
  archiveMessages,
  loadArchivedPage,
  countArchivedBefore,
} from "./db";
import type { Chat, ChatMessage, ChatChar, GenerationConfig } from "./db";
import DBBrowser from "./DBBrowser";

// ══════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════
const RAW_WINDOW_DEFAULT      = 8000;
const SUMMARY_TRIGGER_DEFAULT = 0.65;
const POST_TRIM_DEFAULT       = 3000;

const NVIDIA_API_URL    = import.meta.env.VITE_NVIDIA_API_URL    ?? "/nim-api/v1/chat/completions";
const DEEPSEEK_API_URL  = import.meta.env.VITE_DEEPSEEK_API_URL  ?? "/deepseek-api/chat/completions";
const MOONSHOT_API_URL  = import.meta.env.VITE_MOONSHOT_API_URL  ?? "/moonshot-api/v1/chat/completions";

const NVIDIA_POLL_BASE     = import.meta.env.VITE_NVIDIA_POLL_BASE ?? "/nim-poll/v2/nvcf/pexec/status";
const NVIDIA_POLL_INTERVAL = 1500;
const NVIDIA_POLL_TIMEOUT  = 120000;

const SETTINGS_KEY        = "nvrc-settings";
const DEEPSEEK_R1_ID      = "deepseek-reasoner";
const KIMI_DIRECT_ID      = "kimi-k2.5";
const KIMI_NIM_INSTRUCT_ID = "moonshotai/kimi-k2-instruct";
const KIMI_NIM_THINKING_ID = "moonshotai/kimi-k2-thinking";

const ENV_NVIDIA_KEY   = import.meta.env.VITE_NVIDIA_API_KEY || import.meta.env.VITE_OPENAI_API_KEY || "";
const ENV_DEEPSEEK_KEY = import.meta.env.VITE_DEEPSEEK_API_KEY || "";
const ENV_MOONSHOT_KEY = import.meta.env.VITE_MOONSHOT_API_KEY || "";

const DEFAULT_MODEL        = "meta/llama-4-maverick-17b-128e-instruct";
const SUGGESTION_MODEL_ID  = "meta/llama-3.3-70b-instruct";

// ══════════════════════════════════════════════════════════
// Model registry
// ══════════════════════════════════════════════════════════
interface ModelConfig {
  id: string; name: string; tag: string; rp: number;
  provider: string; providerLabel: string; apiUrl: string;
  apiKeyStorageKey: string; apiKeyPlaceholder: string;
  supportsStreaming: boolean; supportsThinkingParam: boolean;
  supportsCustomSampling: boolean; supportsResponseFormat: boolean;
  alwaysThinking: boolean; maxOutputTokens: number;
  thinkingSwapPair?: { off: string; on: string };
}

const MODELS: ModelConfig[] = [
  { id: "meta/llama-4-maverick-17b-128e-instruct", name: "Llama 4 Maverick 🧠", tag: "llama4", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "meta/llama-4-scout-17b-16e-instruct", name: "Llama 4 Scout", tag: "llama4s", rp: 4, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "meta/llama-3.3-70b-instruct", name: "Llama 3.3 70B 🧠", tag: "llama33", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "meta/llama-3.1-70b-instruct", name: "Llama 3.1 70B", tag: "llama70", rp: 4, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "deepseek-ai/deepseek-v3.2", name: "DeepSeek V3.2", tag: "dsv32", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "qwen/qwen3-coder-480b-a35b-instruct", name: "Qwen3 Coder 480B", tag: "qwen3c", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "qwen/qwen3-235b-a22b", name: "Qwen3 235B-A22B 🧠", tag: "qwen3", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "minimaxai/minimax-m2.7", name: "MiniMax M2.7 230B", tag: "m27", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "deepseek-ai/deepseek-v4-flash", name: "DeepSeek V4 Flash ⚡", tag: "dsv4f", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "nvidia/nemotron-3-nano-30b-a3b", name: "Nemotron 3 Nano 30B", tag: "nano30", rp: 3, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "nvidia/nemotron-3-super-120b-a12b", name: "Nemotron 3 Super 120B 🧠", tag: "super120", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "mistralai/mistral-large-3-675b-instruct-2512", name: "Mistral Large 3 675B", tag: "mlarge3", rp: 4, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: false, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "mistralai/mistral-small-3.1-24b-instruct-2503", name: "Mistral Small 3.1", tag: "msmall31", rp: 3, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: false, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: KIMI_NIM_INSTRUCT_ID, name: "Kimi K2 Instruct", tag: "kiminim", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096, thinkingSwapPair: { off: KIMI_NIM_INSTRUCT_ID, on: KIMI_NIM_THINKING_ID } },
  { id: "moonshotai/kimi-k2-instruct-0905", name: "Kimi K2 Instruct 0905", tag: "kimi0905", rp: 5, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: KIMI_NIM_THINKING_ID, name: "Kimi K2 Thinking", tag: "kimithink", rp: 4, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096, thinkingSwapPair: { off: KIMI_NIM_INSTRUCT_ID, on: KIMI_NIM_THINKING_ID } },
  { id: "z-ai/glm-5.1", name: "GLM 5.1 ✦", tag: "glm51", rp: 4, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "z-ai/glm-4-7b", name: "GLM 4 7B", tag: "glm47", rp: 3, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 4096 },
  { id: "google/gemma-3-27b-it", name: "Gemma 3 27B", tag: "gemma27", rp: 3, provider: "nvidia", providerLabel: "NVIDIA", apiUrl: NVIDIA_API_URL, apiKeyStorageKey: "nvrc-apikey:nvidia", apiKeyPlaceholder: "nvapi-...", supportsStreaming: true, supportsThinkingParam: false, supportsCustomSampling: true, supportsResponseFormat: true, alwaysThinking: false, maxOutputTokens: 2048 },
  { id: KIMI_DIRECT_ID, name: "Kimi 2.5 Direct", tag: "kimi25", rp: 5, provider: "moonshot", providerLabel: "KIMI", apiUrl: MOONSHOT_API_URL, apiKeyStorageKey: "nvrc-apikey:moonshot", apiKeyPlaceholder: "sk-...", supportsStreaming: true, supportsThinkingParam: true, supportsCustomSampling: false, supportsResponseFormat: false, alwaysThinking: false, maxOutputTokens: 16384 },
];

const VALID_MODEL_IDS = new Set(MODELS.map((m) => m.id));

const COMMANDS = [
  { cmd: "/help",    desc: "Show all commands" },
  { cmd: "/?",       desc: "Show keyboard shortcuts" },
  { cmd: "/model",   desc: "List or switch — e.g. /model llama4" },
  { cmd: "/tokens",  desc: "Show token usage and window stats" },
  { cmd: "/summary", desc: "Show active summary in chat" },
  { cmd: "/facts",   desc: "Open Canon Facts editor" },
  { cmd: "/reset",   desc: "Clear chat and summary" },
  { cmd: "/lore",    desc: "Set lore — e.g. /lore Cyberpunk city 2087" },
];

// ══════════════════════════════════════════════════════════
// Settings types
// ══════════════════════════════════════════════════════════
interface AppSettings {
  defaultModel: string;
  rawWindow: number;
  summaryTrigger: number;
  postTrim: number;
  waEnabled: boolean;
  autocompleteOn: boolean;
  autocompleteDelay: number;
  autocompleteMinChars: number;
  autocompleteMaxTokens: number;
  waModelId: string;
  waImpersonateTokens: number;
  waContinueTokens: number;
  waExpandTokens: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultModel:           DEFAULT_MODEL,
  rawWindow:              RAW_WINDOW_DEFAULT,
  summaryTrigger:         SUMMARY_TRIGGER_DEFAULT,
  postTrim:               POST_TRIM_DEFAULT,
  waEnabled:              true,
  autocompleteOn:         true,
  autocompleteDelay:      500,
  autocompleteMinChars:   12,
  autocompleteMaxTokens:  250,
  waModelId:              SUGGESTION_MODEL_ID,
  waImpersonateTokens:    900,
  waContinueTokens:       700,
  waExpandTokens:         3000,
};

const DEFAULT_GENERATION: GenerationConfig = {
  temperatureMode:  "adaptive",
  temperature:      0.85,
  topP:             1,
  maxTokens:        2048,
  frequencyPenalty: 0,
  presencePenalty:  0,
  responseFormat:   "text",
  thinkingEnabled:  false,
  streamingEnabled: false,
  stopText:         "",
};

// ══════════════════════════════════════════════════════════
// CSS
// ══════════════════════════════════════════════════════════
const STYLE = `
@import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=DM+Sans:wght@300;400;500;600&display=swap');
*{box-sizing:border-box;margin:0;padding:0;}
html,body,#root{height:100%;}
body{background:#0a0a0a;font-family:'DM Sans',sans-serif;color:#e0e0e0;overflow:hidden;}
.app{display:flex;flex-direction:column;height:100vh;background:#0d0d0d;position:relative;}
.grid-bg{position:fixed;inset:0;pointer-events:none;z-index:0;background-image:linear-gradient(rgba(118,185,0,.03) 1px,transparent 1px),linear-gradient(90deg,rgba(118,185,0,.03) 1px,transparent 1px);background-size:40px 40px;}

/* ── Header ── */
.header{display:flex;align-items:center;justify-content:space-between;padding:10px 18px;border-bottom:1px solid rgba(118,185,0,.14);background:rgba(10,10,10,.98);backdrop-filter:blur(10px);z-index:20;position:relative;gap:12px;flex-wrap:wrap;}
.logo{display:flex;align-items:center;gap:10px;flex-shrink:0;}
.logo-hex{width:28px;height:28px;background:#76b900;clip-path:polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);}
.logo-text{font-family:'Space Mono',monospace;font-size:12px;font-weight:700;color:#76b900;letter-spacing:2px;}
.logo-sub{font-family:'Space Mono',monospace;font-size:9px;color:#444;letter-spacing:1px;}
.hdr-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.select{background:#141414;border:1px solid rgba(118,185,0,.2);color:#ccc;padding:5px 8px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;cursor:pointer;outline:none;}
.select:focus{border-color:#76b900;}
.ibtn{background:transparent;border:1px solid rgba(255,255,255,.1);color:#888;padding:5px 10px;border-radius:6px;font-size:11px;cursor:pointer;font-family:'Space Mono',monospace;letter-spacing:.5px;transition:all .2s;white-space:nowrap;}
.ibtn:hover:not(:disabled){border-color:#76b900;color:#76b900;}
.ibtn.on{border-color:#76b900;color:#76b900;background:rgba(118,185,0,.08);}
.ibtn.red:hover:not(:disabled){border-color:#ff5050;color:#ff5050;}
.ibtn:disabled{opacity:.35;cursor:not-allowed;}
.tmeter{display:flex;align-items:center;gap:7px;flex-shrink:0;}
.tlabel{font-family:'Space Mono',monospace;font-size:9px;color:#555;letter-spacing:1px;}
.ttrack{width:72px;height:6px;background:#1a1a1a;border-radius:3px;overflow:hidden;border:1px solid #222;}
.tfill{height:100%;border-radius:3px;transition:width .5s,background .5s;}
.tpct{font-family:'Space Mono',monospace;font-size:9px;width:28px;text-align:right;}
.prov-pill{display:flex;align-items:center;gap:5px;font-family:'Space Mono',monospace;font-size:9px;padding:3px 8px;border-radius:20px;border:1px solid rgba(118,185,0,.15);color:#555;flex-shrink:0;}
.prov-pill.ok{border-color:rgba(118,185,0,.3);color:#76b900;}
.prov-pill.miss{border-color:rgba(255,80,80,.3);color:#ff7070;cursor:pointer;animation:pulse-border 1.8s infinite;}
@keyframes pulse-border{0%,100%{border-color:rgba(255,80,80,.3);}50%{border-color:rgba(255,80,80,.7);}}
.pdot{width:6px;height:6px;border-radius:50%;background:currentColor;}
.hdr-dd-wrap{position:relative;display:inline-flex;}
.hdr-dd{position:absolute;top:calc(100% + 6px);right:0;background:#111;border:1px solid rgba(118,185,0,.2);border-radius:7px;min-width:190px;z-index:50;box-shadow:0 8px 30px rgba(0,0,0,.7);overflow:hidden;}
.hdr-dd-item{display:flex;align-items:center;gap:8px;width:100%;background:transparent;border:none;color:#aaa;font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.5px;padding:9px 14px;cursor:pointer;text-align:left;transition:all .15s;border-bottom:1px solid rgba(255,255,255,.03);}
.hdr-dd-item:last-child{border-bottom:none;}
.hdr-dd-item:hover:not(:disabled){background:rgba(118,185,0,.07);color:#76b900;}
.hdr-dd-item:disabled{opacity:.35;cursor:not-allowed;}
.hdr-dd-sep{height:1px;background:rgba(118,185,0,.08);margin:3px 0;}

/* ── Summary progress bar ── */
.sumbar{padding:8px 18px;background:rgba(118,185,0,.04);border-bottom:1px solid rgba(118,185,0,.08);font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1px;}
.sumline{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:6px;}
.sumtrack{height:7px;border-radius:999px;background:#141414;border:1px solid rgba(118,185,0,.18);overflow:hidden;}
.sumfill{height:100%;background:linear-gradient(90deg,#76b900,#b2ff3a);transition:width .25s ease;}

/* ── Body layout ── */
.body-row{display:flex;flex:1;overflow:hidden;position:relative;z-index:1;}

/* ── Chat list ── */
.chat-list{width:200px;border-right:1px solid rgba(118,185,0,.1);background:rgba(8,8,8,.98);display:flex;flex-direction:column;overflow:hidden;flex-shrink:0;}
.cl-hdr{padding:10px 10px 8px;border-bottom:1px solid rgba(118,185,0,.08);}
.cl-new{width:100%;background:transparent;border:1px dashed rgba(118,185,0,.25);color:#76b900;padding:6px;border-radius:6px;cursor:pointer;font-family:'Space Mono',monospace;font-size:10px;letter-spacing:1px;transition:all .2s;}
.cl-new:hover{border-color:#76b900;background:rgba(118,185,0,.05);}
.cl-scroll{flex:1;overflow-y:auto;}
.cl-scroll::-webkit-scrollbar{width:3px;}
.cl-scroll::-webkit-scrollbar-thumb{background:rgba(118,185,0,.12);border-radius:3px;}
.cl-item{display:flex;align-items:center;gap:6px;padding:9px 10px;cursor:pointer;border-left:2px solid transparent;transition:all .15s;border-bottom:1px solid rgba(255,255,255,.03);}
.cl-item:hover{background:rgba(255,255,255,.03);}
.cl-item.active{border-left-color:#76b900;background:rgba(118,185,0,.06);}
.cl-name{flex:1;font-size:11px;color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.4;}
.cl-item.active .cl-name{color:#d0e8a0;}
.cl-rename{flex:1;background:transparent;border:none;border-bottom:1px solid #76b900;color:#d0e8a0;font-size:11px;font-family:'DM Sans',sans-serif;outline:none;}
.cl-del{background:transparent;border:none;color:#333;cursor:pointer;font-size:11px;opacity:0;transition:opacity .15s;padding:2px 4px;}
.cl-item:hover .cl-del{opacity:1;}
.cl-del:hover{color:#ff5050;}
.cl-confirm{font-size:10px;color:#ff7070;display:flex;gap:6px;align-items:center;padding:8px 10px;border-left:2px solid #ff5050;background:rgba(255,80,80,.04);}
.cl-confirm button{background:transparent;border:1px solid;border-radius:4px;padding:2px 7px;cursor:pointer;font-size:10px;}
.cl-confirm .cfy{border-color:#ff5050;color:#ff5050;}
.cl-confirm .cfn{border-color:#555;color:#777;}

/* ── Settings sidebar (left, looks like Parameters) ── */
.settings-panel{width:260px;border-right:1px solid rgba(118,185,0,.12);background:#101010;display:flex;flex-direction:column;overflow:hidden;flex-shrink:0;transition:width .2s,opacity .2s;}
.settings-panel.off{width:0;opacity:0;overflow:hidden;pointer-events:none;}
.sp-hdr{padding:12px 14px 10px;border-bottom:1px solid rgba(118,185,0,.1);font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1.5px;flex-shrink:0;}
.sp-body{flex:1;overflow-y:auto;padding:0 14px 16px;}
.sp-body::-webkit-scrollbar{width:3px;}
.sp-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.12);border-radius:3px;}
.sp-sec{padding:12px 0 8px;border-bottom:1px solid rgba(118,185,0,.06);}
.sp-sec:last-child{border-bottom:none;}
.sp-sec-title{font-family:'Space Mono',monospace;font-size:8px;color:#76b900;letter-spacing:1.3px;margin-bottom:10px;}
.sp-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.02);}
.sp-row:last-child{border-bottom:none;}
.sp-row-col{display:flex;flex-direction:column;gap:5px;padding:5px 0;}
.sp-label{font-size:11px;color:#888;flex:1;line-height:1.3;}
.sp-sub{font-family:'Space Mono',monospace;font-size:8px;color:#3a3a3a;margin-top:1px;}
.sp-select{background:#141414;border:1px solid rgba(118,185,0,.12);color:#ccc;padding:4px 6px;border-radius:4px;font-size:11px;font-family:'DM Sans',sans-serif;outline:none;width:100%;margin-top:3px;}
.sp-field{width:100%;background:#141414;border:1px solid rgba(118,185,0,.12);color:#d0d0d0;padding:6px 8px;border-radius:5px;font-size:11px;font-family:'DM Sans',sans-serif;outline:none;margin-top:3px;}
.sp-field:focus{border-color:rgba(118,185,0,.35);}
.sp-field.miss{border-color:rgba(255,80,80,.4);}
.sp-range{width:100%;accent-color:#76b900;margin-top:4px;}
.sp-switch{position:relative;width:36px;height:20px;display:inline-block;flex-shrink:0;}
.sp-switch input{opacity:0;width:0;height:0;}
.sp-slider{position:absolute;inset:0;background:#1a1a1a;border:1px solid rgba(255,255,255,.07);border-radius:999px;transition:all .2s;cursor:pointer;}
.sp-slider:before{content:"";position:absolute;height:14px;width:14px;left:2px;top:2px;background:#555;border-radius:50%;transition:all .2s;}
.sp-switch input:checked + .sp-slider{background:rgba(118,185,0,.18);border-color:#76b900;}
.sp-switch input:checked + .sp-slider:before{transform:translateX(16px);background:#76b900;}
.sp-val{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;}
.sp-miss-badge{font-family:'Space Mono',monospace;font-size:8px;color:#ff7070;background:rgba(255,80,80,.08);border:1px solid rgba(255,80,80,.2);padding:2px 6px;border-radius:3px;}
.sp-help{font-family:'Space Mono',monospace;font-size:8px;color:#444;line-height:1.4;margin-top:3px;}

/* ── Lore sidebar ── */
.sidebar{width:260px;border-right:1px solid rgba(118,185,0,.08);background:rgba(9,9,9,.98);display:flex;flex-direction:column;overflow-y:auto;transition:width .2s,opacity .2s;flex-shrink:0;}
.sidebar.off{width:0;opacity:0;overflow:hidden;pointer-events:none;}
.sidebar::-webkit-scrollbar{width:3px;}
.sidebar::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:3px;}
.s-section{padding:14px 14px 10px;border-bottom:1px solid rgba(118,185,0,.06);}
.s-label{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1.5px;margin-bottom:7px;display:block;}
.s-sub{font-family:'Space Mono',monospace;font-size:9px;color:#555;letter-spacing:.6px;margin-top:6px;}
.s-ta{width:100%;background:#111;border:1px solid rgba(118,185,0,.1);color:#bbb;padding:8px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;min-height:70px;line-height:1.5;}
.s-ta:focus{border-color:rgba(118,185,0,.3);}
.s-ta::placeholder{color:#2a2a2a;}
.char-cards{display:flex;flex-direction:column;gap:8px;}
.char-card{background:#111;border:1px solid rgba(118,185,0,.08);border-radius:7px;overflow:hidden;}
.char-card-hdr{display:flex;align-items:center;gap:6px;padding:6px 8px;background:rgba(118,185,0,.04);border-bottom:1px solid rgba(118,185,0,.06);}
.ch-num{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;background:rgba(118,185,0,.1);padding:1px 6px;border-radius:3px;}
.ch-row{display:flex;flex-direction:column;gap:5px;padding:8px;}
.ch-inp{width:100%;background:transparent;border:none;border-bottom:1px solid rgba(118,185,0,.12);color:#ccc;padding:3px 2px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.ch-inp:focus{border-bottom-color:rgba(118,185,0,.4);}
.ch-inp::placeholder{color:#2a2a2a;}
.ch-ta{width:100%;background:transparent;border:1px solid rgba(118,185,0,.08);color:#aaa;padding:5px 7px;border-radius:4px;font-size:11px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;min-height:50px;}
.ch-ta:focus{border-color:rgba(118,185,0,.25);}
.char-actions{display:flex;gap:6px;padding:0 8px 8px;}
.char-btn{background:transparent;border:1px solid rgba(255,255,255,.07);color:#555;padding:3px 8px;border-radius:4px;font-size:10px;cursor:pointer;font-family:'Space Mono',monospace;transition:all .15s;}
.char-btn:hover{border-color:#76b900;color:#76b900;}
.char-btn.danger:hover{border-color:#ff5050;color:#ff5050;}
.add-char{margin:10px 14px 14px;width:calc(100% - 28px);background:transparent;border:1px dashed rgba(118,185,0,.15);color:#555;padding:5px;border-radius:6px;cursor:pointer;font-family:'Space Mono',monospace;font-size:9px;letter-spacing:1px;transition:all .2s;}
.add-char:hover{border-color:#76b900;color:#76b900;}
.sys-prompt-label{color:#b06000 !important;}

/* ── Chat area ── */
.chat-area{flex:1;display:flex;flex-direction:column;overflow:hidden;position:relative;}
.messages{flex:1;overflow-y:auto;padding:20px 16px 10px;display:flex;flex-direction:column;gap:14px;}
.messages::-webkit-scrollbar{width:4px;}
.messages::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.bbl{display:flex;flex-direction:column;max-width:84%;}
.bbl.user{align-self:flex-end;}
.bbl.ai{align-self:flex-start;}
.bbl.system{align-self:center;max-width:90%;}
.bmeta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;}
.brole{font-family:'Space Mono',monospace;font-size:9px;color:#444;letter-spacing:.5px;display:flex;align-items:center;gap:8px;}
.bbl.user .brole{color:#76b900;justify-content:flex-end;}
.bbl.system .brole{color:#f0b800;}
.btok{font-size:8px;}
.btools{display:flex;gap:6px;opacity:.75;}
.btool{background:transparent;border:1px solid rgba(255,255,255,.08);border-radius:4px;color:#666;font-family:'Space Mono',monospace;font-size:9px;padding:2px 6px;cursor:pointer;transition:all .15s;}
.btool:hover:not(:disabled){border-color:#76b900;color:#76b900;}
.btool.danger:hover:not(:disabled){border-color:#ff5050;color:#ff5050;}
.btool:disabled{opacity:.4;cursor:not-allowed;}
.bcontent{padding:11px 14px;border-radius:8px;font-size:13px;line-height:1.65;white-space:pre-wrap;word-break:break-word;}
.bbl.user .bcontent{background:rgba(118,185,0,.09);border:1px solid rgba(118,185,0,.18);color:#d8f0a0;border-radius:8px 8px 2px 8px;}
.bbl.ai .bcontent{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);color:#d8d8d8;border-radius:8px 8px 8px 2px;}
.bbl.system .bcontent{background:rgba(240,184,0,.04);border:1px solid rgba(240,184,0,.18);color:#c8a800;font-family:'Space Mono',monospace;font-size:11px;border-radius:6px;text-align:left;}
.editbox{display:flex;flex-direction:column;gap:8px;background:rgba(255,255,255,.02);border:1px solid rgba(118,185,0,.12);padding:10px;border-radius:8px;}
.editbox .ta{max-height:220px;min-height:110px;}
.editactions{display:flex;justify-content:flex-end;gap:8px;}
.load-more{display:flex;justify-content:center;padding:8px 0 4px;}
.load-more-btn{background:transparent;border:1px solid rgba(118,185,0,.18);color:#76b900;font-family:'Space Mono',monospace;font-size:9px;letter-spacing:1px;padding:5px 14px;border-radius:20px;cursor:pointer;transition:all .2s;}
.load-more-btn:hover{border-color:#76b900;background:rgba(118,185,0,.07);}
.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;gap:12px;}
.empty-hex{width:40px;height:40px;background:#76b900;clip-path:polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);}
.empty-txt{font-family:'Space Mono',monospace;font-size:11px;color:#76b900;letter-spacing:2px;}
.err-bar{padding:6px 16px;background:rgba(255,80,80,.07);border-top:1px solid rgba(255,80,80,.15);font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;letter-spacing:.5px;}

/* ── WA result banner ── */
.wa-result{margin:0 16px 8px;background:rgba(118,185,0,.04);border:1px solid rgba(118,185,0,.16);border-radius:8px;overflow:hidden;}
.wa-result-hdr{display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border-bottom:1px solid rgba(118,185,0,.1);background:rgba(118,185,0,.03);}
.wa-result-label{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1.2px;}
.wa-result-actions{display:flex;gap:6px;}
.wa-result-body{padding:10px 12px;font-size:13px;font-family:'DM Sans',sans-serif;color:#c8e090;line-height:1.6;white-space:pre-wrap;word-break:break-word;max-height:160px;overflow-y:auto;}
.wa-result-body::-webkit-scrollbar{width:3px;}
.wa-result-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.15);border-radius:3px;}
.wa-accept{background:rgba(118,185,0,.12);border:1px solid rgba(118,185,0,.3);color:#76b900;font-family:'Space Mono',monospace;font-size:9px;padding:2px 9px;border-radius:4px;cursor:pointer;transition:all .15s;letter-spacing:.5px;}
.wa-accept:hover{background:rgba(118,185,0,.22);border-color:#76b900;}
.wa-dismiss{background:transparent;border:1px solid rgba(255,255,255,.07);color:#444;font-family:'Space Mono',monospace;font-size:9px;padding:2px 7px;border-radius:4px;cursor:pointer;transition:all .15s;}
.wa-dismiss:hover{border-color:#ff5050;color:#ff5050;}

/* ── Ghost autocomplete ── */
.autosuggest{font-size:13px;padding:8px 12px;margin-bottom:0;color:rgba(118,185,0,.45);background:rgba(118,185,0,.03);border:1px solid rgba(118,185,0,.1);border-radius:6px 6px 0 0;border-bottom:none;white-space:pre-wrap;word-break:break-word;line-height:1.5;font-family:'DM Sans',sans-serif;display:flex;gap:8px;align-items:flex-start;}
.autosuggest-text{flex:1;}
.autosuggest-accept{flex-shrink:0;background:transparent;border:1px solid rgba(118,185,0,.2);color:rgba(118,185,0,.6);font-family:'Space Mono',monospace;font-size:9px;padding:2px 7px;border-radius:4px;cursor:pointer;transition:all .15s;}
.autosuggest-accept:hover{border-color:#76b900;color:#76b900;}

/* ── Input area ── */
.iarea{padding:10px 16px 10px;border-top:1px solid rgba(118,185,0,.08);background:rgba(9,9,9,.98);display:flex;gap:8px;align-items:flex-end;}
.ta{flex:1;background:#111;border:1px solid rgba(118,185,0,.14);color:#e0e0e0;padding:10px 13px;border-radius:8px;font-size:13px;font-family:'DM Sans',sans-serif;resize:none;outline:none;line-height:1.5;max-height:160px;overflow-y:auto;}
.ta:focus{border-color:rgba(118,185,0,.35);}
.ta::placeholder{color:#2a2a2a;}
.sbtn{background:#76b900;border:none;color:#0a0a0a;padding:10px 16px;border-radius:8px;font-family:'Space Mono',monospace;font-size:11px;font-weight:700;cursor:pointer;letter-spacing:.5px;transition:all .2s;flex-shrink:0;height:42px;}
.sbtn:hover:not(:disabled){background:#8fd400;box-shadow:0 0 12px rgba(118,185,0,.3);}
.sbtn:disabled{opacity:.4;cursor:not-allowed;}

/* ── WA bar ── */
.wa-bar{display:flex;align-items:center;gap:6px;padding:5px 16px 10px;background:rgba(9,9,9,.98);border-top:1px solid rgba(118,185,0,.05);}
.wa-left{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1;}
.wabtn{background:transparent;border:1px solid rgba(255,255,255,.07);color:#555;padding:4px 10px;border-radius:6px;font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.5px;cursor:pointer;transition:all .18s;white-space:nowrap;display:flex;align-items:center;gap:5px;}
.wabtn:hover:not(:disabled){border-color:#76b900;color:#76b900;}
.wabtn.on{border-color:rgba(118,185,0,.4);color:#76b900;background:rgba(118,185,0,.06);}
.wabtn:disabled{opacity:.3;cursor:not-allowed;}
.wabtn.loading{border-color:rgba(118,185,0,.3);color:rgba(118,185,0,.5);}
.wabtn-params{background:transparent;border:1px solid rgba(118,185,0,.25);color:#76b900;padding:4px 12px;border-radius:6px;font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.5px;cursor:pointer;transition:all .18s;white-space:nowrap;flex-shrink:0;}
.wabtn-params:hover{border-color:#76b900;background:rgba(118,185,0,.08);}
.wa-spinner{width:6px;height:6px;border-radius:50%;border:1px solid rgba(118,185,0,.25);border-top-color:#76b900;animation:spin .65s linear infinite;display:inline-block;flex-shrink:0;}
@keyframes spin{to{transform:rotate(360deg);}}
.hint{font-family:'Space Mono',monospace;font-size:9px;color:#555;padding:2px 16px 6px;letter-spacing:.5px;}

/* ── Notepad floating panel (outside body-row) ── */
.np-panel{position:fixed;top:60px;right:20px;width:320px;background:#101010;border:1px solid rgba(118,185,0,.18);border-radius:10px;box-shadow:-8px 8px 30px rgba(0,0,0,.5);z-index:115;display:flex;flex-direction:column;}
.np-hdr{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid rgba(118,185,0,.1);}
.np-title{font-family:'Space Mono',monospace;font-size:10px;color:#76b900;letter-spacing:1.2px;}
.np-ta{flex:1;background:transparent;border:none;color:#d0d0d0;padding:12px 14px;font-size:13px;font-family:'DM Sans',sans-serif;resize:none;outline:none;line-height:1.6;min-height:200px;}
.np-foot{padding:6px 12px;border-top:1px solid rgba(118,185,0,.06);font-family:'Space Mono',monospace;font-size:8px;color:#333;letter-spacing:.8px;}

/* ── Modals ── */
.overlay{position:fixed;inset:0;background:rgba(0,0,0,.75);backdrop-filter:blur(4px);z-index:100;display:flex;align-items:center;justify-content:center;}
.modal{background:#111;border:1px solid rgba(118,185,0,.18);border-radius:10px;width:560px;max-width:95vw;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.8);}
.mhdr{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid rgba(118,185,0,.1);}
.mhdr-title{font-family:'Space Mono',monospace;font-size:11px;color:#76b900;letter-spacing:1.5px;}
.mhdr-close{background:transparent;border:none;color:#555;font-size:16px;cursor:pointer;line-height:1;padding:2px 6px;border-radius:4px;transition:all .15s;}
.mhdr-close:hover{color:#ff5050;}
.mbody{padding:16px 18px;flex:1;overflow-y:auto;}
.mbody::-webkit-scrollbar{width:3px;}
.mbody::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:3px;}
.m-ta{width:100%;background:#0d0d0d;border:1px solid rgba(118,185,0,.12);color:#ccc;padding:10px 12px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;line-height:1.6;min-height:200px;}
.m-ta:focus{border-color:rgba(118,185,0,.3);}
.m-hint{font-family:'Space Mono',monospace;font-size:9px;color:#333;margin-top:8px;letter-spacing:.5px;}
.mfoot{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid rgba(118,185,0,.08);}

/* ── Parameters drawer ── */
.drawer-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:90;}
.drawer{position:fixed;top:0;right:0;width:380px;max-width:94vw;height:100vh;background:#101010;border-left:1px solid rgba(118,185,0,.14);box-shadow:-12px 0 40px rgba(0,0,0,.5);z-index:110;display:flex;flex-direction:column;}
.drawer-hdr{display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid rgba(118,185,0,.1);}
.drawer-title{font-family:'Space Mono',monospace;font-size:11px;color:#76b900;letter-spacing:1.4px;}
.drawer-body{flex:1;overflow-y:auto;padding:0 18px 18px;}
.drawer-body::-webkit-scrollbar{width:4px;}
.drawer-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.12);border-radius:4px;}
.dsec{padding:16px 0;border-bottom:1px solid rgba(118,185,0,.06);}
.dsec:last-child{border-bottom:none;}
.dttl{font-family:'Space Mono',monospace;font-size:10px;color:#76b900;letter-spacing:1.3px;margin-bottom:10px;}
.frow{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;}
.flabel{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#a7a7a7;}
.fhelp{font-family:'Space Mono',monospace;font-size:9px;color:#555;line-height:1.4;}
.field,.stop-input{width:100%;background:#111;border:1px solid rgba(118,185,0,.12);color:#d0d0d0;padding:8px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.field:focus,.stop-input:focus{border-color:rgba(118,185,0,.35);}
.field:disabled,.stop-input:disabled{opacity:.5;cursor:not-allowed;}
.range{width:100%;accent-color:#76b900;}
.seg{display:flex;gap:6px;}
.seg .ibtn{flex:1;padding:6px 8px;font-size:10px;}
.tog{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;}
.switch{position:relative;width:42px;height:24px;display:inline-block;}
.switch input{opacity:0;width:0;height:0;}
.slider{position:absolute;inset:0;background:#1b1b1b;border:1px solid rgba(255,255,255,.08);border-radius:999px;transition:all .2s;}
.slider:before{content:"";position:absolute;height:18px;width:18px;left:2px;top:2px;background:#777;border-radius:50%;transition:all .2s;}
.switch input:checked + .slider{background:rgba(118,185,0,.2);border-color:#76b900;}
.switch input:checked + .slider:before{transform:translateX(18px);background:#76b900;}
.kv{font-family:'Space Mono',monospace;font-size:10px;color:#777;}
.warn{font-family:'Space Mono',monospace;font-size:9px;color:#b78b00;background:rgba(240,184,0,.05);border:1px solid rgba(240,184,0,.16);padding:8px 10px;border-radius:6px;line-height:1.4;}
.key-miss{font-family:'Space Mono',monospace;font-size:9px;color:#ff7070;background:rgba(255,80,80,.05);border:1px solid rgba(255,80,80,.18);padding:8px 10px;border-radius:6px;line-height:1.4;margin-bottom:8px;}
.key-inp-wrap{position:relative;}
.key-inp-miss{border-color:rgba(255,80,80,.4) !important;}
.drawer-foot{padding:14px 18px;border-top:1px solid rgba(118,185,0,.08);display:flex;justify-content:flex-end;gap:8px;}

/* ── Toast ── */
.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1a1a1a;border:1px solid rgba(118,185,0,.3);color:#a0c860;font-family:'Space Mono',monospace;font-size:11px;padding:8px 18px;border-radius:20px;z-index:200;letter-spacing:.5px;box-shadow:0 4px 20px rgba(0,0,0,.5);animation:fadeUp .2s ease;}
@keyframes fadeUp{from{opacity:0;transform:translateX(-50%) translateY(8px);}to{opacity:1;transform:translateX(-50%) translateY(0);}}

/* ── MEMSIGHT panel ── */
.ms-panel{position:fixed;top:0;right:0;width:440px;max-width:96vw;height:100vh;background:#0d0d0d;border-left:1px solid rgba(118,185,0,.16);box-shadow:-16px 0 50px rgba(0,0,0,.7);z-index:110;display:flex;flex-direction:column;}
.ms-hdr{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid rgba(118,185,0,.12);flex-shrink:0;background:#0f0f0f;}
.ms-hdr-left{display:flex;flex-direction:column;gap:2px;}
.ms-title{font-family:'Space Mono',monospace;font-size:11px;color:#76b900;letter-spacing:1.5px;}
.ms-meta{font-family:'Space Mono',monospace;font-size:8px;color:#444;letter-spacing:.8px;}
.ms-tabs{display:flex;gap:0;border-bottom:1px solid rgba(118,185,0,.08);flex-shrink:0;background:#0f0f0f;}
.ms-tab{flex:1;background:transparent;border:none;border-bottom:2px solid transparent;color:#444;font-family:'Space Mono',monospace;font-size:8px;letter-spacing:.8px;padding:9px 4px;cursor:pointer;transition:all .15s;}
.ms-tab:hover{color:#76b900;}
.ms-tab.on{border-bottom-color:#76b900;color:#76b900;background:rgba(118,185,0,.03);}
.ms-body{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px;}
.ms-body::-webkit-scrollbar{width:3px;}
.ms-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:3px;}
.ms-section-label{font-family:'Space Mono',monospace;font-size:8px;color:#555;letter-spacing:1.2px;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid rgba(118,185,0,.05);}
.ms-ta{width:100%;background:#111;border:1px solid rgba(118,185,0,.1);color:#ccc;padding:8px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;line-height:1.5;min-height:80px;}
.ms-ta:focus{border-color:rgba(118,185,0,.3);}
.ms-action-row{display:flex;gap:6px;justify-content:flex-end;margin-top:6px;}
.ms-btn{background:transparent;border:1px solid rgba(255,255,255,.08);color:#555;font-family:'Space Mono',monospace;font-size:9px;padding:4px 9px;border-radius:4px;cursor:pointer;transition:all .15s;white-space:nowrap;}
.ms-btn:hover{border-color:#76b900;color:#76b900;}
.ms-btn:disabled{opacity:.35;cursor:not-allowed;}
.ms-btn.danger:hover{border-color:#ff5050;color:#ff5050;}
.ms-btn.pin:hover{border-color:#f0b800;color:#f0b800;}
.ms-btn.primary{border-color:rgba(118,185,0,.3);color:#76b900;}
.ms-btn.primary:hover{border-color:#76b900;background:rgba(118,185,0,.08);}
.ms-msg-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:7px;overflow:hidden;margin-bottom:6px;}
.ms-msg-card.user{border-color:rgba(118,185,0,.12);}
.ms-msg-card.system{border-color:rgba(240,184,0,.1);}
.ms-msg-card-hdr{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;background:rgba(255,255,255,.02);border-bottom:1px solid rgba(255,255,255,.03);}
.ms-msg-role{font-family:'Space Mono',monospace;font-size:8px;color:#444;letter-spacing:.8px;}
.ms-msg-card.user .ms-msg-role{color:#76b900;}
.ms-msg-card.system .ms-msg-role{color:#c8a800;}
.ms-msg-toks{font-family:'Space Mono',monospace;font-size:8px;color:#333;}
.ms-msg-tools{display:flex;gap:4px;}
.ms-msg-body{padding:8px 10px;font-size:12px;font-family:'DM Sans',sans-serif;color:#ccc;line-height:1.55;white-space:pre-wrap;word-break:break-word;outline:none;min-height:30px;}
.ms-msg-body[contenteditable="true"]:focus{border-radius:0 0 7px 7px;outline:1px solid rgba(118,185,0,.2);}
.ms-msg-card.user .ms-msg-body{color:#d8f0a0;}
.ms-msg-card.system .ms-msg-body{color:#c8a800;font-family:'Space Mono',monospace;font-size:10px;}
.ms-fact-list{display:flex;flex-direction:column;gap:4px;}
.ms-fact-row{display:flex;gap:6px;align-items:center;}
.ms-fact-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.1);color:#ccc;padding:5px 8px;border-radius:5px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.ms-fact-inp:focus{border-color:rgba(118,185,0,.3);}
.ms-add{background:transparent;border:1px dashed rgba(118,185,0,.2);color:#555;font-family:'Space Mono',monospace;font-size:9px;padding:5px;border-radius:5px;cursor:pointer;width:100%;margin-top:6px;transition:all .2s;}
.ms-add:hover{border-color:#76b900;color:#76b900;}
.ms-empty{font-family:'Space Mono',monospace;font-size:9px;color:#333;text-align:center;padding:24px 0;}
.ms-foot{padding:10px 16px;border-top:1px solid rgba(118,185,0,.07);display:flex;gap:6px;justify-content:space-between;align-items:center;flex-shrink:0;background:#0f0f0f;}
.ms-foot-left{font-family:'Space Mono',monospace;font-size:8px;color:#333;letter-spacing:.8px;}
.ms-foot-right{display:flex;gap:6px;}

@media (max-width: 1000px){
  .chat-list{width:160px;}
  .settings-panel{width:220px;}
  .sidebar{position:absolute;left:0;top:0;bottom:0;z-index:25;box-shadow:16px 0 30px rgba(0,0,0,.45);}
  .sidebar.off{transform:translateX(-100%);width:260px;opacity:1;}
  .bbl{max-width:92%;}
}
`;

// ══════════════════════════════════════════════════════════
// Pure helpers
// ══════════════════════════════════════════════════════════
const est = (text = "") =>
  Math.ceil((text || "").split(/\s+/).filter(Boolean).length * 1.3);

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const trimToWindow = (msgs: ChatMessage[], maxTok: number): ChatMessage[] => {
  let total = 0;
  const result: ChatMessage[] = [];
  for (let i = msgs.length - 1; i >= 0; i--) {
    const t = est(msgs[i].content);
    if (total + t > maxTok) break;
    result.unshift(msgs[i]);
    total += t;
  }
  return result;
};

const getAdaptiveTemp = (txt = "") => {
  if (/fight|attack|shoot|run|danger|combat|stab|slash|battle/i.test(txt)) return 0.7;
  if (/say|ask|tell|talk|whisper|speak|reply|answer|conversation/i.test(txt)) return 0.9;
  return 0.85;
};

const similarity = (a = "", b = "") => {
  const sa = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const sb = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  return [...sa].filter((t) => sb.has(t)).length / Math.max(sa.size, 1);
};

const parseStops = (text = "") => {
  const items = text.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
  if (!items.length) return undefined;
  return items.length === 1 ? items[0] : items;
};

const buildStopHint = (stopText: string) => {
  const stops = parseStops(stopText);
  if (!stops) return "none";
  if (Array.isArray(stops)) return stops.join(" · ");
  return stops;
};

const getModelById = (id: string): ModelConfig =>
  MODELS.find((m) => m.id === id) || MODELS[0];

// ══════════════════════════════════════════════════════════
// Normalization helpers
// ══════════════════════════════════════════════════════════
const normalizeSettings = (value: Partial<AppSettings>): AppSettings => {
  const next = { ...DEFAULT_SETTINGS, ...(value || {}) };
  if (!VALID_MODEL_IDS.has(next.defaultModel)) next.defaultModel = DEFAULT_MODEL;
  next.rawWindow              = clamp(Number(next.rawWindow)      || RAW_WINDOW_DEFAULT,      4000,   128000);
  next.summaryTrigger         = clamp(Number(next.summaryTrigger) || SUMMARY_TRIGGER_DEFAULT, 0.5,    0.8);
  next.postTrim               = clamp(Number(next.postTrim)       || POST_TRIM_DEFAULT,       1000,   64000);
  next.autocompleteMinChars   = clamp(Number(next.autocompleteMinChars)   || 12,  3,    50);
  next.autocompleteMaxTokens  = clamp(Number(next.autocompleteMaxTokens)  || 250, 50,   600);
  next.waImpersonateTokens    = clamp(Number(next.waImpersonateTokens)    || 900, 200,  4000);
  next.waContinueTokens       = clamp(Number(next.waContinueTokens)       || 700, 200,  4000);
  next.waExpandTokens         = clamp(Number(next.waExpandTokens)         || 3000,200,  8000);
  return next;
};

const normalizeGeneration = (generation: Partial<GenerationConfig>, modelId = ""): GenerationConfig => {
  const next = { ...DEFAULT_GENERATION, ...(generation || {}) };
  next.temperature      = clamp(Number(next.temperature)      || DEFAULT_GENERATION.temperature,      0, 1.2);
  next.topP             = clamp(Number(next.topP)             || DEFAULT_GENERATION.topP,             0, 1);
  next.maxTokens        = clamp(Number(next.maxTokens)        || DEFAULT_GENERATION.maxTokens,        1, 262144);
  next.frequencyPenalty = clamp(Number(next.frequencyPenalty) || DEFAULT_GENERATION.frequencyPenalty, 0, 2);
  next.presencePenalty  = clamp(Number(next.presencePenalty)  || DEFAULT_GENERATION.presencePenalty,  0, 2);
  next.responseFormat   = next.responseFormat === "json" ? "json" : "text";
  next.temperatureMode  = next.temperatureMode === "manual" ? "manual" : "adaptive";
  if (modelId === DEEPSEEK_R1_ID)       next.thinkingEnabled = true;
  if (modelId === KIMI_NIM_THINKING_ID) next.thinkingEnabled = true;
  if (modelId === KIMI_NIM_INSTRUCT_ID) next.thinkingEnabled = false;
  return next;
};

const normalizeChat = (chat: Partial<Chat> & { id?: string }, fallbackModel = DEFAULT_MODEL): Chat => {
  const safeModel = VALID_MODEL_IDS.has(chat?.model ?? "") ? chat!.model! : fallbackModel;
  return {
    id:                 chat?.id || crypto.randomUUID(),
    name:               chat?.name || "New chat " + new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    createdAt:          chat?.createdAt || Date.now(),
    updatedAt:          chat?.updatedAt || Date.now(),
    model:              safeModel,
    lore:               chat?.lore || "",
    chars:              (chat?.chars?.length ? chat.chars : [{ id: 1, name: "", desc: "" }]) as ChatChar[],
    messages:           Array.isArray(chat?.messages) ? chat.messages as ChatMessage[] : [],
    nextSeqNum:         typeof chat?.nextSeqNum === "number" ? chat.nextSeqNum : (Array.isArray(chat?.messages) ? chat.messages!.length : 0),
    summary:            chat?.summary || "",
    facts:              chat?.facts || "",
    customInstructions: chat?.customInstructions || "",
    sysPrompt:          chat?.sysPrompt || "",
    generation:         normalizeGeneration(chat?.generation || {}, safeModel),
  };
};

const getInitialSettings = (): AppSettings => {
  try { return normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); }
  catch { return normalizeSettings({}); }
};

const getInitialApiKeys = () => {
  const legacyNvidia = localStorage.getItem("nvrc-apikey") || ENV_NVIDIA_KEY;
  return {
    nvidia:   localStorage.getItem("nvrc-apikey:nvidia")   || legacyNvidia,
    deepseek: localStorage.getItem("nvrc-apikey:deepseek") || ENV_DEEPSEEK_KEY,
    moonshot: localStorage.getItem("nvrc-apikey:moonshot") || ENV_MOONSHOT_KEY,
  };
};

const persistApiKey = (key: string, value: string) => {
  if (value) localStorage.setItem(key, value);
  else localStorage.removeItem(key);
};

const mkChat = (settings: AppSettings, overrides: Partial<Chat> = {}): Chat =>
  normalizeChat({
    id:        crypto.randomUUID(),
    name:      "New chat " + new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    model:     settings.defaultModel,
    lore:      "",
    chars:     [{ id: 1, name: "", desc: "" }],
    messages:  [],
    summary:   "",
    facts:     "",
    customInstructions: "",
    sysPrompt: "",
    nextSeqNum: 0,
    generation: { ...DEFAULT_GENERATION },
    ...overrides,
  }, settings.defaultModel);

// ══════════════════════════════════════════════════════════
// Provider request builders
// ══════════════════════════════════════════════════════════
interface BuildParams {
  messages: ChatMessage[];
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

function buildNvidiaPayload(modelConfig: ModelConfig, params: BuildParams) {
  const body: Record<string, unknown> = {
    model:      modelConfig.id,
    messages:   params.messages,
    max_tokens: Math.min(params.maxTokens, modelConfig.maxOutputTokens),
  };
  if (params.stream)                   body.stream             = true;
  if (params.stop != null)             body.stop               = params.stop;
  if (params.temperature != null)      body.temperature        = params.temperature;
  if (params.topP != null)             body.top_p              = params.topP;
  if (params.frequencyPenalty != null) body.frequency_penalty  = params.frequencyPenalty;
  if (params.presencePenalty  != null) body.presence_penalty   = params.presencePenalty;
  if (modelConfig.supportsResponseFormat && params.responseFormat === "json")
    body.response_format = { type: "json_object" };
  return body;
}

function buildDeepSeekPayload(modelConfig: ModelConfig, params: BuildParams) {
  const body: Record<string, unknown> = {
    model:       modelConfig.id,
    messages:    params.messages,
    max_tokens:  Math.min(params.maxTokens, modelConfig.maxOutputTokens),
    temperature: 1,
    top_p:       1,
  };
  if (params.stream)       body.stream = true;
  if (params.stop != null) body.stop   = params.stop;
  return body;
}

function buildMoonshotPayload(modelConfig: ModelConfig, params: BuildParams) {
  const thinking = !!params.thinkingEnabled;
  const body: Record<string, unknown> = {
    model:       modelConfig.id,
    messages:    params.messages,
    max_tokens:  Math.min(params.maxTokens, modelConfig.maxOutputTokens),
    temperature: thinking ? 1 : 0.6,
    top_p:       0.95,
    thinking:    { type: thinking ? "enabled" : "disabled" },
  };
  if (params.stream)       body.stream = true;
  if (params.stop != null) body.stop   = params.stop;
  return body;
}

function buildProviderPayload(modelConfig: ModelConfig, params: BuildParams) {
  switch (modelConfig.provider) {
    case "deepseek": return buildDeepSeekPayload(modelConfig, params);
    case "moonshot":  return buildMoonshotPayload(modelConfig, params);
    case "nvidia":
    default:          return buildNvidiaPayload(modelConfig, params);
  }
}

function normalizeAssistantContent(_modelConfig: ModelConfig, data: any): string | null {
  const choice = data?.choices?.[0];
  if (!choice) return null;
  const msg = choice.message || choice.delta || {};
  const content = msg.content;
  if (content && content.trim()) return content;
  return null;
}

function categorizeError(status: number, body: any, modelConfig: ModelConfig, mode = "") {
  const prov    = modelConfig.providerLabel;
  const modeStr = mode ? ` (${mode})` : "";
  const detail  = body?.error?.message || body?.detail || body?.message || "";
  if (status === 401) return `⚠ ${prov} API key invalid or expired — check PARAMETERS`;
  if (status === 402) return `⚠ ${prov} billing required — check your account`;
  if (status === 403) return `⚠ ${prov} access denied — key has no access to this model`;
  if (status === 429) return `⚠ Rate limit reached at ${prov}${modeStr} — please wait`;
  if (status === 503) return `⚠ ${prov} model temporarily unavailable${modeStr} — try another model`;
  if (status === 400) return `⚠ Request rejected by ${prov}${modeStr}: ${detail || "invalid parameters"}`;
  return `⚠ ${prov} API error ${status}${modeStr}: ${detail || "unknown"}`;
}

async function pollNvidiaResult(reqId: string, apiKey: string, signal?: AbortSignal): Promise<Response> {
  const url   = `${NVIDIA_POLL_BASE}/${reqId}`;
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

async function executeRequest(modelConfig: ModelConfig, apiKey: string, payload: unknown, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(modelConfig.apiUrl, {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    signal,
    body:    JSON.stringify(payload),
  });
  if (modelConfig.provider === "nvidia" && res.status === 202) {
    const reqId = res.headers.get("NVCF-ReqId");
    if (!reqId) throw new Error("NVIDIA 202 Accepted without NVCF-ReqId header");
    return pollNvidiaResult(reqId, apiKey, signal);
  }
  return res;
}

function parseStreamChunk(raw: string): string | null {
  if (!raw || raw === "[DONE]") return null;
  try {
    const json  = JSON.parse(raw);
    const delta = json.choices?.[0]?.delta;
    if (!delta) return null;
    return delta.content || null;
  } catch { return null; }
}

interface StreamCallbacks {
  onStart?: () => void;
  onToken?: (token: string, full: string) => void;
  onDone?:  (full: string) => void;
}

async function streamAssistant(
  res: Response,
  { onStart, onToken, onDone }: StreamCallbacks = {}
): Promise<string | null> {
  const reader = res.body?.getReader?.();
  if (!reader) return null;

  const decoder = new TextDecoder();
  let buffer = "";
  let full   = "";

  onStart?.();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() || "";
      for (const part of parts) {
        const dataLines = part
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.replace(/^data:\s*/, ""));
        for (const raw of dataLines) {
          if (raw === "[DONE]") { reader.cancel(); onDone?.(full); return full || null; }
          const token = parseStreamChunk(raw);
          if (token) { full += token; onToken?.(token, full); }
        }
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }

  onDone?.(full);
  return full || null;
}

function getEffectiveThinking(modelConfig: ModelConfig, generation: GenerationConfig): boolean {
  if (modelConfig.alwaysThinking)        return true;
  if (modelConfig.supportsThinkingParam) return !!generation.thinkingEnabled;
  if (modelConfig.thinkingSwapPair)      return modelConfig.id === modelConfig.thinkingSwapPair.on;
  return false;
}

function getEffectiveGeneration(modelConfig: ModelConfig, generation: GenerationConfig): GenerationConfig {
  if (modelConfig.id === KIMI_DIRECT_ID) {
    const thinking = !!generation.thinkingEnabled;
    return { ...generation, temperature: thinking ? 1 : 0.6, topP: 0.95, frequencyPenalty: 0, presencePenalty: 0, responseFormat: "text" };
  }
  if (modelConfig.id === DEEPSEEK_R1_ID)
    return { ...generation, temperature: 1, topP: 1, frequencyPenalty: 0, presencePenalty: 0 };
  return generation;
}

const estimateTotal = (msgs: ChatMessage[], sys: string) =>
  est(sys) + msgs.reduce((acc, m) => acc + est(m.content), 0);

// ══════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════
export default function App() {
  const [settings, setSettings] = useState<AppSettings>(getInitialSettings);
  const chats = useLiveQuery(
    () => db.chats.orderBy("updatedAt").reverse().toArray().then(
      (all) => all.map((c) => normalizeChat(c, settings.defaultModel))
    ),
    [settings.defaultModel],
    [] as Chat[]
  );
  const [activeId, setActiveId] = useState<string | null>(null);

  const [model,              setModel]              = useState(settings.defaultModel);
  const [lore,               setLore]               = useState("");
  const [chars,              setChars]              = useState<ChatChar[]>([{ id: 1, name: "", desc: "" }]);
  const [messages,           setMessages]           = useState<ChatMessage[]>([]);
  const [summary,            setSummary]            = useState("");
  const [facts,              setFacts]              = useState("");
  const [chatName,           setChatName]           = useState("");
  const [createdAt,          setCreatedAt]          = useState<number>(Date.now);
  const [customInstructions, setCustomInstructions] = useState("");
  const [sysPrompt,          setSysPrompt]          = useState("");
  const [generation,         setGeneration]         = useState<GenerationConfig>({ ...DEFAULT_GENERATION });

  const [displayMessages, setDisplayMessages] = useState<ChatMessage[]>([]);
  const [hasMore,         setHasMore]         = useState(false);

  const [apiKeys,         setApiKeys]         = useState(getInitialApiKeys);
  const [input,           setInput]           = useState("");
  const [loading,         setLoading]         = useState(false);
  const [summing,         setSumming]         = useState(false);
  const [sidebar,         setSidebar]         = useState(true);
  const [showSumModal,    setShowSumModal]    = useState(false);
  const [showFactsModal,  setShowFactsModal]  = useState(false);
  const [showSettings,    setShowSettings]    = useState(false);
  const [showInst,        setShowInst]        = useState(false);
  const [showDBBrowser,   setShowDBBrowser]   = useState(false);
  const [showNotepad,     setShowNotepad]     = useState(false);
  const [showMemsight,    setShowMemsight]    = useState(false);
  const [ddMemory,        setDdMemory]        = useState(false);
  const [editSum,         setEditSum]         = useState("");
  const [editFacts,       setEditFacts]       = useState("");
  const [toast,           setToast]           = useState("");
  const [error,           setError]           = useState("");
  const [renamingId,      setRenamingId]      = useState<string | null>(null);
  const [renameVal,       setRenameVal]       = useState("");
  const [confirmDelId,    setConfirmDelId]    = useState<string | null>(null);
  const [editingIdx,      setEditingIdx]      = useState<number | null>(null);
  const [editingText,     setEditingText]     = useState("");
  const [sumPct,          setSumPct]          = useState(0);
  const [autoScroll,      setAutoScroll]      = useState(true);
  const [notepadText,     setNotepadText]     = useState(() => localStorage.getItem("nvrc-notepad") || "");

  const [msTab,       setMsTab]       = useState("recent");
  const [msEditSum,   setMsEditSum]   = useState("");
  const [msEditFacts, setMsEditFacts] = useState<string[]>([]);
  const [msEditMsgs,  setMsEditMsgs]  = useState<ChatMessage[]>([]);

  const [autoEnabled,  setAutoEnabled]  = useState(true);
  const [autoSuggest,  setAutoSuggest]  = useState("");
  const [autoLoading,  setAutoLoading]  = useState(false);
  const autoAbortRef    = useRef<AbortController | null>(null);
  const autoDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [waMode,    setWaMode]    = useState<string | null>(null);
  const [waResult,  setWaResult]  = useState("");
  const [waLoading, setWaLoading] = useState(false);
  const waAbortRef      = useRef<AbortController | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const debounceRef     = useRef<ReturnType<typeof setTimeout> | null>(null);

  const taRef          = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef      = useRef<HTMLDivElement | null>(null);
  const messagesRef    = useRef<HTMLDivElement | null>(null);
  const nextId         = useRef(2);
  const nextSeqNumRef  = useRef(0);
  const toastTimer     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimer      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIdRef    = useRef<string | null>(null);
  const summingRef     = useRef(false);
  const abortRef       = useRef<AbortController | null>(null);
  const sumTimerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const sumResetRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoScrollRef  = useRef(true);

  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);
  useEffect(() => { autoScrollRef.current = autoScroll; }, [autoScroll]);
  useEffect(() => { localStorage.setItem("nvrc-notepad", notepadText); }, [notepadText]);
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }, [settings]);

  useEffect(() => {
    persistApiKey("nvrc-apikey:nvidia",   apiKeys.nvidia);
    persistApiKey("nvrc-apikey:deepseek", apiKeys.deepseek);
    persistApiKey("nvrc-apikey:moonshot", apiKeys.moonshot);
    localStorage.removeItem("nvrc-apikey");
  }, [apiKeys]);

  useEffect(() => {
    if (activeIdRef.current) return;
    if (!chats || chats.length === 0) return;
    applyChat(chats[0]);
  }, [chats]); // eslint-disable-line

  useEffect(() => {
    if (activeIdRef.current) return;
    if (chats === undefined) return;
    if (chats.length > 0) return;
    const first = mkChat(settings);
    saveChat(first).catch(console.error);
  }, [chats]); // eslint-disable-line

  // Force save on state changes — 300ms debounce (was 800ms)
  useEffect(() => {
    if (!activeId) return;
    clearTimeout(saveTimer.current!);
    saveTimer.current = setTimeout(() => {
      saveChat(normalizeChat({
        id: activeId, name: chatName, createdAt, updatedAt: Date.now(),
        model, lore, chars, messages, summary, facts, customInstructions, sysPrompt,
        nextSeqNum: nextSeqNumRef.current, generation,
      }, settings.defaultModel)).catch(console.error);
    }, 300);
    return () => clearTimeout(saveTimer.current!);
  }, [activeId, chatName, chars, createdAt, customInstructions, sysPrompt, facts, generation, lore, messages, model, settings.defaultModel, summary]); // eslint-disable-line

  useEffect(() => {
    setDisplayMessages((prev) => {
      const archiveCount = prev.length > messages.length ? prev.length - messages.length : 0;
      return [...prev.slice(0, archiveCount), ...messages];
    });
  }, [messages]);

  useEffect(() => {
    if (!activeId || nextSeqNumRef.current === 0) { setHasMore(false); return; }
    const oldestSeq = nextSeqNumRef.current - messages.length;
    if (oldestSeq <= 0) { setHasMore(false); return; }
    countArchivedBefore(activeId, oldestSeq).then((n) => setHasMore(n > 0)).catch(() => setHasMore(false));
  }, [activeId, messages]); // eslint-disable-line

  useEffect(() => {
    if (!autoScrollRef.current) return;
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  }, [messages, loading, editingIdx]);

  useEffect(() => {
    if (model === KIMI_NIM_THINKING_ID && !generation.thinkingEnabled)
      setGeneration((prev) => ({ ...prev, thinkingEnabled: true }));
    else if (model === KIMI_NIM_INSTRUCT_ID && generation.thinkingEnabled)
      setGeneration((prev) => ({ ...prev, thinkingEnabled: false }));
  }, [generation.thinkingEnabled, model]); // eslint-disable-line

  useEffect(() => () => {
    abortRef.current?.abort();
    clearTimeout(toastTimer.current!);
    if (sumTimerRef.current) clearInterval(sumTimerRef.current);
    clearTimeout(sumResetRef.current!);
  }, []);

  const modelObj          = getModelById(model);
  const activeApiKey      = apiKeys[modelObj.provider as keyof typeof apiKeys] || "";
  const effectiveGen      = getEffectiveGeneration(modelObj, generation);
  const effectiveThinking = getEffectiveThinking(modelObj, generation);
  const rawToks  = messages.reduce((acc, m) => acc + est(m.content), 0);
  const pct      = Math.min(100, Math.round((rawToks / settings.rawWindow) * 100));
  const fillColor = pct > 80 ? "#ff5050" : pct > 55 ? "#f0b800" : "#76b900";
  const hasKey   = !!activeApiKey.trim();
  const stopHint = buildStopHint(generation.stopText);

  // ── Helpers ──────────────────────────────────────────
  const popToast = (msg: string) => {
    clearTimeout(toastTimer.current!);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  };

  function buildChatSnapshot(id: string): Chat {
    return normalizeChat({ id, name: chatName, createdAt, updatedAt: Date.now(), model, lore, chars, messages, summary, facts, customInstructions, sysPrompt, nextSeqNum: nextSeqNumRef.current, generation }, settings.defaultModel);
  }

  function applyChat(chat: Chat) {
    const c = normalizeChat(chat, settings.defaultModel);
    setActiveId(c.id);
    setModel(c.model);
    setLore(c.lore);
    setChars(c.chars);
    setMessages(c.messages);
    setDisplayMessages(c.messages);
    setSummary(c.summary);
    setFacts(c.facts);
    setChatName(c.name);
    setCreatedAt(c.createdAt);
    setCustomInstructions(c.customInstructions);
    setSysPrompt(c.sysPrompt || "");
    setGeneration(c.generation);
    nextId.current        = Math.max(...c.chars.map((ch) => ch.id), 1) + 1;
    nextSeqNumRef.current = c.nextSeqNum ?? c.messages.length;
    setHasMore(false);
    setEditingIdx(null);
    setEditingText("");
    setError("");
  }

  async function loadOlderMessages() {
    if (!activeId || !hasMore) return;
    const oldestSeq = nextSeqNumRef.current - displayMessages.length;
    if (oldestSeq <= 0) { setHasMore(false); return; }
    const page = await loadArchivedPage(activeId, oldestSeq, 30).catch(() => []);
    if (!page.length) { setHasMore(false); return; }
    const el = messagesRef.current;
    const prevH = el ? el.scrollHeight : 0;
    setDisplayMessages((prev) => [...page.map((r) => ({ role: r.role, content: r.content })), ...prev]);
    requestAnimationFrame(() => { if (el) el.scrollTop += el.scrollHeight - prevH; });
    const newOldest = oldestSeq - page.length;
    if (newOldest <= 0) { setHasMore(false); return; }
    countArchivedBefore(activeId, newOldest).then((n) => setHasMore(n > 0)).catch(() => setHasMore(false));
  }

  function flushSave() {
    if (!activeIdRef.current) return Promise.resolve();
    clearTimeout(saveTimer.current!);
    return saveChat(buildChatSnapshot(activeIdRef.current)).catch(console.error);
  }

  function forceSaveNow() {
    if (!activeIdRef.current) return;
    clearTimeout(saveTimer.current!);
    saveChat(buildChatSnapshot(activeIdRef.current)).then(() => popToast("✓ Saved to memory")).catch(console.error);
  }

  function setModelSafe(nextModelId: string) {
    const m = getModelById(nextModelId);
    setModel(m.id);
    setError("");
    setGeneration((prev) => {
      if (m.id === KIMI_NIM_THINKING_ID) return { ...prev, thinkingEnabled: true };
      if (m.id === KIMI_NIM_INSTRUCT_ID) return { ...prev, thinkingEnabled: false };
      if (m.id === KIMI_DIRECT_ID)       return { ...prev, responseFormat: "text" };
      return prev;
    });
  }

  function updateGeneration(field: keyof GenerationConfig, value: unknown) {
    setGeneration((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "temperature") next.temperatureMode = "manual";
      return next;
    });
  }

  function setSettingsValue(field: keyof AppSettings, value: unknown) {
    setSettings((prev) => normalizeSettings({ ...prev, [field]: value } as AppSettings));
  }

  function toggleThinking(enabled: boolean) {
    if (modelObj.supportsThinkingParam) {
      setGeneration((prev) => ({ ...prev, thinkingEnabled: enabled }));
      return;
    }
    if (modelObj.thinkingSwapPair) {
      setGeneration((prev) => ({ ...prev, thinkingEnabled: enabled }));
      setModelSafe(enabled ? modelObj.thinkingSwapPair.on : modelObj.thinkingSwapPair.off);
    }
  }

  function buildSys(curSummary: string, curFacts: string) {
    let s = sysPrompt.trim()
      ? sysPrompt.trim() + "\n\n"
      : "You are playing multiple characters in a collaborative roleplay. Stay in character at all times. Follow the player's directions precisely.\n\n";
    if (lore.trim())               s += `=== SETTING & LORE ===\n${lore.trim()}\n\n`;
    const active = chars.filter((ch) => ch.name.trim());
    if (active.length) {
      s += "=== YOUR CHARACTERS ===\n";
      active.forEach((ch) => { s += `▸ ${ch.name.trim()}\n${ch.desc.trim() || "(no description)"}\n\n`; });
    }
    if (customInstructions.trim()) s += `=== EXTRA INSTRUCTIONS ===\n${customInstructions.trim()}\n\n`;
    if (curFacts.trim())   s += `=== CANON FACTS ===\n${curFacts.trim()}\n\n`;
    if (curSummary.trim()) s += `=== STORY SO FAR ===\n${curSummary.trim()}\n\n`;
    return s.trim();
  }

  function startSummaryProgress() {
    if (sumTimerRef.current) clearInterval(sumTimerRef.current);
    clearTimeout(sumResetRef.current!);
    setSumPct(0);
    sumTimerRef.current = setInterval(() => setSumPct((p) => p >= 85 ? p : Math.min(85, p + 4)), 350);
  }

  function finishSummaryProgress() {
    if (sumTimerRef.current) clearInterval(sumTimerRef.current);
    setSumPct(100);
    sumResetRef.current = setTimeout(() => setSumPct(0), 650);
  }

  async function callSumAPI(msgs: ChatMessage[], existingFacts: string, currentChars: ChatChar[]) {
    const charSections = currentChars.filter((ch) => ch.name.trim())
      .map((ch) => `[${ch.name.trim()}]\nWhat this character did, said, decided, or feels.`).join("\n\n");
    const prompt =
`You are a story state extractor. Return structured output ONLY — no preamble, no extra text.

EXISTING CANON FACTS (preserve unless explicitly contradicted or resolved):
${existingFacts.trim() || "(none yet)"}

Return in this EXACT format:

<SUMMARY>
[Plot]
What happened.

${charSections || "[Characters]\nNotable character actions."}

[Player Direction]
What the player is steering toward.
</SUMMARY>

<FACTS>
[FACTS]
- one fact per line

[RELATIONSHIPS]
- one relationship per line
</FACTS>

Rules:
- SUMMARY under 700 words
- FACTS: preserve existing, add new, remove only if explicitly resolved
- No invented facts

--- CONVERSATION ---
${msgs.map((m) => `${m.role === "user" ? "▸ PLAYER" : "▸ AI"}: ${m.content}`).join("\n\n")}`;

    const payload = buildProviderPayload(modelObj, {
      messages:         [{ role: "user", content: prompt }],
      maxTokens:        Math.min(1500, modelObj.maxOutputTokens),
      stop:             undefined,
      stream:           false,
      thinkingEnabled:  false,
      temperature:      modelObj.supportsCustomSampling ? 0.25 : undefined,
      topP:             modelObj.supportsCustomSampling ? 1     : undefined,
      frequencyPenalty: 0,
      presencePenalty:  0,
      responseFormat:   "text",
    });

    const res = await executeRequest(modelObj, activeApiKey, payload, undefined);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(categorizeError(res.status, body, modelObj, "summary"));
    }
    const data = await res.json();
    const raw  = normalizeAssistantContent(modelObj, data) ?? "";
    const summaryMatch = raw.match(/<SUMMARY>([\s\S]*?)<\/SUMMARY>/);
    const factsMatch   = raw.match(/<FACTS>([\s\S]*?)<\/FACTS>/);
    return {
      summary: summaryMatch?.[1]?.trim() ?? raw,
      facts:   factsMatch?.[1]?.trim()   ?? existingFacts,
    };
  }

  async function robustSummary(msgs: ChatMessage[], existingFacts: string, currentChars: ChatChar[], retries = 2) {
    let last = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const result = await callSumAPI(msgs, existingFacts, currentChars);
      last = result;
      if (result.summary.includes("[Plot]") && result.summary.includes("[Player Direction]")) return result;
    }
    return last!;
  }

  async function doSummary(msgs: ChatMessage[], manual = false) {
    if (summingRef.current) return null;
    summingRef.current = true;
    setSumming(true);
    startSummaryProgress();
    try {
      const { summary: newSum, facts: newFacts } = await robustSummary(msgs, facts, chars);
      const trimmed = trimToWindow(msgs, settings.postTrim);
      const dropped = msgs.slice(0, msgs.length - trimmed.length);
      if (dropped.length > 0 && activeIdRef.current) {
        const seqStart = nextSeqNumRef.current - msgs.length;
        archiveMessages(activeIdRef.current, dropped, seqStart).catch(console.error);
      }
      setSummary(newSum);
      setFacts(newFacts);
      setMessages(trimmed);
      popToast(manual ? "✓ Memory updated — summary + facts saved" : "✓ Auto-memory updated");
      return { newSum, newFacts, trimmed };
    } catch (e: any) {
      popToast(e.message || "⚠ Summary failed");
      return null;
    } finally {
      finishSummaryProgress();
      summingRef.current = false;
      setSumming(false);
    }
  }

  function addSys(content: string) { setMessages((prev) => [...prev, { role: "system", content }]); }

  function handleCommand(txt: string): boolean {
    const [cmd, ...args] = txt.slice(1).trim().split(/\s+/);
    const arg = args.join(" ");
    switch (cmd.toLowerCase()) {
      case "help": case "?":
        addSys(COMMANDS.map((c) => `${c.cmd.padEnd(12)} — ${c.desc}`).join("\n"));
        return true;
      case "keys": case "kb":
        addSys(
          "── KEYBOARD SHORTCUTS ────────────────\n" +
          "Enter            Send message\n" +
          "Shift+Enter      New line in input\n" +
          "Tab              Accept autocomplete suggestion\n" +
          "Escape           Cancel writing assist / dismiss suggestion\n" +
          "\n── WRITING ASSIST ────────────────────\n" +
          "✍ IMPERSONATE    AI writes your next message\n" +
          "→ CONTINUE       AI extends what you've typed\n" +
          "⟳ EXPAND         AI expands your skeleton into full prose\n" +
          "\n── AUTOCOMPLETE ──────────────────────\n" +
          "Fires automatically while typing (configurable delay)\n" +
          "Tab              Accept and append suggestion\n" +
          "Escape           Dismiss suggestion\n" +
          "\n── COMMANDS ──────────────────────────\n" +
          COMMANDS.map((c) => `${c.cmd.padEnd(12)} ${c.desc}`).join("\n")
        );
        return true;
      case "model":
        if (!arg) addSys(MODELS.map((m) => `${m.tag.padEnd(10)} ${m.name}  (RP: ${"★".repeat(m.rp)})`).join("\n"));
        else {
          const found = MODELS.find((m) => m.tag === arg.toLowerCase() || m.id === arg);
          if (found) { setModelSafe(found.id); popToast(`Model: ${found.name}`); }
          else addSys(`⚠ Model '${arg}' not found. Use /model for a list.`);
        }
        return true;
      case "tokens":
        addSys(
          `Token window  : ${rawToks} / ${settings.rawWindow} (${pct}%)\n` +
          `Sum trigger   : ${Math.round(settings.rawWindow * settings.summaryTrigger)} tok\n` +
          `Post-trim     : ${settings.postTrim} tok\n` +
          `Summary       : ${summary ? est(summary) + " tok" : "empty"}\n` +
          `Facts         : ${facts   ? est(facts)   + " tok" : "empty"}\n` +
          `Stops         : ${buildStopHint(generation.stopText)}`
        );
        return true;
      case "summary":
        addSys(summary ? `=== STORY SO FAR ===\n${summary}` : "No summary yet. Use Memory → Summarize now.");
        return true;
      case "facts":
        setEditFacts(facts);
        setShowFactsModal(true);
        return true;
      case "reset":
        setMessages([]); setSummary(""); setFacts(""); setError("");
        popToast("✓ Chat reset");
        return true;
      case "lore":
        if (arg) { setLore(arg); popToast("✓ Lore updated"); }
        else addSys("Usage: /lore [text]");
        return true;
      default:
        return false;
    }
  }

  async function submitMessage(rawText: string, baseMessages: ChatMessage[] = messages) {
    const txt = rawText.trim();
    if (!txt || loading) return;

    if (txt.startsWith("/")) {
      setInput("");
      if (taRef.current) taRef.current.style.height = "auto";
      const handled = handleCommand(txt);
      if (!handled) addSys(`⚠ Unknown command: ${txt.split(" ")[0]} — use /help`);
      return;
    }

    if (!hasKey) {
      setError(`Enter a ${modelObj.providerLabel} API key via PARAMETERS or SETTINGS first.`);
      setShowInst(true);
      return;
    }

    setInput("");
    if (taRef.current) taRef.current.style.height = "auto";
    setError("");
    setEditingIdx(null);
    setEditingText("");
    setAutoScroll(true);
    autoScrollRef.current = true;
    setAutoSuggest("");
    clearTimeout(autoDebounceRef.current!);
    clearTimeout(debounceRef.current!);
    suggestAbortRef.current?.abort();
    autoAbortRef.current?.abort();

    const userMsg: ChatMessage = { role: "user", content: txt };
    let updated = [...baseMessages, userMsg];
    nextSeqNumRef.current += 1;

    if (baseMessages.length === 0) {
      const name = txt.slice(0, 40) + (txt.length > 40 ? "…" : "");
      setChatName(name);
    }

    setMessages(updated);
    setLoading(true);

    let curSummary = summary;
    let curFacts   = facts;
    let curMsgs    = updated;

    const sys0  = buildSys(curSummary, curFacts);
    const total = estimateTotal(updated.filter((m) => m.role !== "system"), sys0);

    if (total > settings.rawWindow * settings.summaryTrigger && !summingRef.current) {
      const result = await doSummary(updated, false);
      if (result) { curSummary = result.newSum; curFacts = result.newFacts; curMsgs = result.trimmed; }
    }

    const sys   = buildSys(curSummary, curFacts);
    const convo = curMsgs.filter((m) => m.role !== "system");
    const win   = trimToWindow(convo, Math.max(512, settings.rawWindow - est(sys) - 300));
    const stop  = parseStops(generation.stopText);
    const temperature = modelObj.supportsCustomSampling
      ? (generation.temperatureMode === "adaptive" ? getAdaptiveTemp(txt) : effectiveGen.temperature)
      : undefined;

    const canStream = effectiveGen.streamingEnabled && modelObj.supportsStreaming;

    const baseParams: BuildParams = {
      messages:         [{ role: "system", content: sys }, ...win],
      maxTokens:        effectiveGen.maxTokens,
      temperature,
      topP:             modelObj.supportsCustomSampling ? effectiveGen.topP             : undefined,
      frequencyPenalty: modelObj.supportsCustomSampling ? effectiveGen.frequencyPenalty : undefined,
      presencePenalty:  modelObj.supportsCustomSampling ? effectiveGen.presencePenalty  : undefined,
      responseFormat:   effectiveGen.responseFormat,
      stop,
      thinkingEnabled:  effectiveThinking,
    };

    try {
      abortRef.current?.abort();
      abortRef.current = new AbortController();
      const signal = abortRef.current.signal;

      let reply: string | null = null;

      if (canStream) {
        const streamPayload = buildProviderPayload(modelObj, { ...baseParams, stream: true });
        const res = await executeRequest(modelObj, activeApiKey, streamPayload, signal);

        if (!res.ok) {
          const body = await res.json().catch(async () => ({ message: await res.text().catch(() => "") }));
          setError(categorizeError(res.status, body, modelObj, "stream"));
          setLoading(false);
          abortRef.current = null;
          return;
        }

        reply = await streamAssistant(res, {
          onStart: () => setMessages((prev) => [...prev, { role: "assistant", content: "" }]),
          onToken: (_t, full) => setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (!last || last.role !== "assistant") next.push({ role: "assistant", content: full });
            else next[next.length - 1] = { ...last, content: full };
            return next;
          }),
        });

        if (!reply) {
          popToast("⚠ Stream empty — retrying non-stream");
          setMessages((prev) => {
            const next = [...prev];
            if (next[next.length - 1]?.role === "assistant" && !next[next.length - 1].content) next.pop();
            return next;
          });
          const fallbackPayload = buildProviderPayload(modelObj, { ...baseParams, stream: false });
          const fallbackRes = await executeRequest(modelObj, activeApiKey, fallbackPayload, signal);
          if (!fallbackRes.ok) {
            const body = await fallbackRes.json().catch(async () => ({ message: await fallbackRes.text().catch(() => "") }));
            setError(categorizeError(fallbackRes.status, body, modelObj, "non-stream fallback"));
            setLoading(false);
            abortRef.current = null;
            return;
          }
          const fallbackData = await fallbackRes.json();
          reply = normalizeAssistantContent(modelObj, fallbackData);
          if (reply) setMessages((prev) => [...prev, { role: "assistant", content: reply! }]);
        }
      } else {
        const payload = buildProviderPayload(modelObj, { ...baseParams, stream: false });
        const res     = await executeRequest(modelObj, activeApiKey, payload, signal);
        if (!res.ok) {
          const body = await res.json().catch(async () => ({ message: await res.text().catch(() => "") }));
          setError(categorizeError(res.status, body, modelObj, "non-stream"));
          setLoading(false);
          abortRef.current = null;
          return;
        }
        const data = await res.json();
        reply = normalizeAssistantContent(modelObj, data);
        if (reply) setMessages((prev) => [...prev, { role: "assistant", content: reply! }]);
      }

      if (reply && similarity(reply, txt) > 0.9) {
        setMessages((prev) => {
          const next = [...prev];
          if (next[next.length - 1]?.role === "assistant") next.pop();
          return next;
        });
        setError("⚠ Echo detected — response discarded");
        nextSeqNumRef.current = Math.max(0, nextSeqNumRef.current - 1);
      } else if (reply) {
        nextSeqNumRef.current += 1;
        // Force immediate save after AI reply
        if (activeIdRef.current) {
          clearTimeout(saveTimer.current!);
          saveChat(normalizeChat({
            id: activeIdRef.current, name: chatName, createdAt, updatedAt: Date.now(),
            model, lore, chars,
            messages: [...updated, { role: "assistant", content: reply }],
            summary, facts, customInstructions, sysPrompt,
            nextSeqNum: nextSeqNumRef.current, generation,
          }, settings.defaultModel)).catch(console.error);
        }
      }

      if (!reply) {
        setMessages((prev) => {
          const next = [...prev];
          if (next[next.length - 1]?.role === "assistant" && !next[next.length - 1].content)
            next[next.length - 1] = { ...next[next.length - 1], content: "(no response)" };
          return next;
        });
      }
    } catch (e: any) {
      if (e.name === "AbortError") {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant" && !last.content)
            next[next.length - 1] = { ...last, content: "(interrupted)" };
          return next;
        });
        popToast("⚠ Response interrupted");
      } else {
        setError("⚠ Network error: " + e.message);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  }

  function abortChat() { abortRef.current?.abort(); }

  function newChat() {
    flushSave();
    const c = mkChat(settings, { model });
    applyChat(c);
    saveChat(c).catch(console.error);
  }

  function switchChat(id: string) {
    if (id === activeId) return;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    flushSave();
    const target = chats!.find((c) => c.id === id);
    if (target) applyChat(target);
  }

  async function deleteChat(id: string) {
    setConfirmDelId(null);
    await deleteChatFromDB(id).catch(console.error);
    if (id === activeId) {
      const remaining = (chats || []).filter((c) => c.id !== id);
      if (remaining.length) {
        applyChat(remaining[0]);
      } else {
        const fresh = mkChat(settings);
        await saveChat(fresh).catch(console.error);
        applyChat(fresh);
      }
    }
  }

  function commitRename(id: string, value: string) {
    const name = value.trim();
    setRenamingId(null);
    if (!name) return;
    setChatName(name);
    saveChat({ ...buildChatSnapshot(id), name }).catch(console.error);
  }

  function updateChar(id: number, field: keyof ChatChar, value: string) {
    setChars((prev) => prev.map((ch) => ch.id === id ? { ...ch, [field]: value } : ch));
  }
  function addChar()            { setChars((prev) => [...prev, { id: nextId.current++, name: "", desc: "" }]); }
  function removeChar(id: number) { if (chars.length > 1) setChars((prev) => prev.filter((ch) => ch.id !== id)); }

  function extractDirectives(text: string) {
    const directives: string[] = [];
    const clean = text.replace(/#([^#]+)#/g, (_: string, d: string) => { directives.push(d.trim()); return ""; });
    return { clean: clean.trim(), directives };
  }

  // ── Unified autocomplete ──────────────────────────────
  async function runAutocomplete(currentInput: string) {
    autoAbortRef.current?.abort();
    const controller = new AbortController();
    autoAbortRef.current = controller;

    setAutoLoading(true);
    setAutoSuggest("");

    const suggModel = getModelById(settings.waModelId || SUGGESTION_MODEL_ID);
    const nvidiaKey = apiKeys.nvidia;
    if (!nvidiaKey || !currentInput.trim()) { setAutoLoading(false); return; }

    const ctx = messages
      .filter((m) => m.role !== "system")
      .slice(-6)
      .map((m) => (m.role === "user" ? "PLAYER" : "AI") + ": " + m.content)
      .join("\n\n");

    const memParts = [
      lore.trim()  ? "=== LORE ===\n" + lore.trim() : "",
      chars.filter(c => c.name.trim()).length
        ? "=== CHARACTERS ===\n" + chars.filter(c => c.name.trim()).map(c => "▸ " + c.name + ": " + (c.desc || "")).join("\n")
        : "",
      facts.trim()   ? "=== FACTS ===\n"   + facts.trim()   : "",
      summary.trim() ? "=== SUMMARY ===\n" + summary.trim() : "",
    ].filter(Boolean).join("\n\n");

    const { clean: skeleton, directives } = extractDirectives(currentInput);
    const directiveStr = directives.length
      ? "\n=== REQUIRED DIRECTIVES ===\n" + directives.map(d => "• " + d).join("\n")
      : "";

    const sysContent = [
      sysPrompt.trim() ? "=== RULES ===\n" + sysPrompt.trim() : "",
      "You are an inline co-writer. Continue or expand the player's text seamlessly. Return ONLY the continuation — no explanation, no labels, no repetition of existing text.",
    ].filter(Boolean).join("\n\n");

    const usrContent = [
      memParts,
      ctx ? "=== CONTEXT ===\n" + ctx : "",
      "=== USER DRAFT (HIGHEST PRIORITY) ===\n" + skeleton + directiveStr,
      "Continue or expand:",
    ].filter(Boolean).join("\n\n");

    const payload = buildNvidiaPayload(suggModel, {
      messages: [{ role: "system", content: sysContent }, { role: "user", content: usrContent }],
      stream: true,
      maxTokens: settings.autocompleteMaxTokens,
      temperature: 0.72,
      topP: 0.95,
      responseFormat: "text",
    });

    try {
      const res = await fetch(suggModel.apiUrl, {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${nvidiaKey}` },
        signal:  controller.signal,
        body:    JSON.stringify(payload),
      });
      if (!res.ok) { setAutoLoading(false); return; }
      await streamAssistant(res, {
        onToken: (_t, full) => setAutoSuggest(full),
        onDone:  ()         => setAutoLoading(false),
      });
    } catch (e: any) {
      if (e.name !== "AbortError") console.warn("[autocomplete]", e.message);
      setAutoLoading(false);
    }
  }

  function triggerAutocomplete(val: string) {
    clearTimeout(autoDebounceRef.current!);
    clearTimeout(debounceRef.current!);
    setAutoSuggest("");
    if (!val.trim() || val.length < settings.autocompleteMinChars) { setAutoLoading(false); return; }
    if (settings.autocompleteOn && apiKeys.nvidia) {
      autoDebounceRef.current = setTimeout(() => runAutocomplete(val), settings.autocompleteDelay);
    }
  }

  function acceptAutoSuggest() {
    if (!autoSuggest) return;
    autoAbortRef.current?.abort();
    const base   = input.trimEnd();
    const joined = base ? base + " " + autoSuggest.trimStart() : autoSuggest;
    setInput(joined);
    setAutoSuggest("");
    setAutoLoading(false);
    if (taRef.current) {
      taRef.current.style.height = "auto";
      taRef.current.style.height = Math.min(taRef.current.scrollHeight, 160) + "px";
      taRef.current.focus();
    }
  }

  // ── Writing Assist ────────────────────────────────────
  function detectLang() {
    const sample = messages.filter(m => m.role !== "system").slice(-10).map(m => m.content).join(" ");
    const nl = (sample.match(/\b(ik|je|jij|we|hij|zij|het|de|een|en|van|naar|met|voor|op|dat|maar|ook|als|kan|moet|heeft|zijn|wordt|door|aan|bij|uit|nog|al|zo|wel|geen|meer|dan|nu|wat|wie|hoe|waar|wanneer|zegt|doet|gaat|wil|was|werd|hebben|waren|worden)\b/gi) || []).length;
    const en = (sample.match(/\b(the|a|an|is|are|was|were|be|been|have|has|had|do|does|did|will|would|could|should|may|might|can|that|this|with|for|from|into|about|over|through|after|before|when|where|who|what|how|very|good|great|just|now|also|but|and|or|not|if|so|by|all|some|any|yes|he|she|they|it|you|says|goes|wants|gets|comes|looks|feels|walks|turns|tells|asks)\b/gi) || []).length;
    return nl > en ? "nl" : "en";
  }

  function detectImpersonateTarget() {
    const firstWord = input.trim().split(/\s+/)[0] || "";
    if (firstWord.length > 1 && firstWord === firstWord.toUpperCase() && /^[A-Z]+$/.test(firstWord)) return firstWord;
    return null;
  }

  function clearWa() {
    waAbortRef.current?.abort();
    suggestAbortRef.current?.abort();
    clearTimeout(debounceRef.current!);
    setWaMode(null);
    setWaResult("");
    setWaLoading(false);
  }

  function acceptWa() {
    if (!waResult) return;
    if (waMode === "impersonate") setInput(waResult);
    else if (waMode === "continue") setInput((prev) => prev ? prev + " " + waResult : waResult);
    else if (waMode === "rewrite")  setInput(waResult);
    requestAnimationFrame(() => {
      if (taRef.current) {
        taRef.current.style.height = "auto";
        taRef.current.style.height = Math.min(taRef.current.scrollHeight, 160) + "px";
        taRef.current.focus();
      }
    });
    clearWa();
  }

  async function runWa(mode: string) {
    waAbortRef.current?.abort();
    const controller = new AbortController();
    waAbortRef.current = controller;

    setWaMode(mode);
    setWaResult("");
    setWaLoading(true);

    const suggModel = getModelById(settings.waModelId || SUGGESTION_MODEL_ID);
    const nvidiaKey = apiKeys.nvidia;
    if (!nvidiaKey) { setWaLoading(false); popToast("⚠ NVIDIA key required for writing assist"); return; }

    const isNL = detectLang() === "nl";
    const recentMsgs = messages.filter(m => m.role !== "system").slice(-16);
    const ctx = recentMsgs.map(m => (m.role === "user" ? (isNL ? "SPELER" : "PLAYER") : "AI") + ": " + m.content).join("\n\n");

    const memoryBlocks = [
      lore.trim()    ? (isNL ? "=== WERELD / LORE ===" : "=== WORLD / LORE ===")     + "\n" + lore.trim()    : "",
      chars.filter(c => c.name.trim()).length
        ? (isNL ? "=== PERSONAGES ===" : "=== CHARACTERS ===")
          + "\n" + chars.filter(c => c.name.trim()).map(c => "▸ " + c.name + ": " + (c.desc.trim() || "(no description)")).join("\n")
        : "",
      facts.trim()   ? (isNL ? "=== CANON FEITEN ===" : "=== CANON FACTS ===")       + "\n" + facts.trim()   : "",
      summary.trim() ? (isNL ? "=== VERHAAL TOT NU TOE ===" : "=== STORY SO FAR ===") + "\n" + summary.trim() : "",
    ].filter(Boolean).join("\n\n");

    const charNames = chars.filter(c => c.name.trim()).map(c => c.name.trim());

    let systemContent = "", userContent = "";
    let maxTokens = settings.waImpersonateTokens;
    let temperature = 0.82;

    if (mode === "impersonate") {
      const targetHint = detectImpersonateTarget();
      const targetChar = targetHint ? chars.find(c => c.name.trim().toUpperCase() === targetHint) || { name: targetHint, desc: "" } : null;
      const targetDesc = targetChar
        ? `Character: ${targetChar.name}\nDescription: ${(targetChar as ChatChar).desc || "(no explicit description — infer from context)"}`
        : charNames.length
          ? `Choose the most appropriate character to write as next. Available: ${charNames.join(", ")}. Infer who should speak based on story flow.`
          : "Write the player's next message based on the natural flow of the story.";

      systemContent = (sysPrompt.trim() ? "=== HARD RULES (ALWAYS RESPECT) ===\n" + sysPrompt.trim() + "\n\n" : "") +
        "You are a masterful writing assistant for collaborative roleplay. Your task: write the PLAYER's next input — their action, dialogue, or direction — based on the story. THINK CAREFULLY before writing: who is speaking? What is the player trying to achieve? How does this voice sound? Return ONLY the player's text — no explanation, no labels, no quotes, no preamble.";
      userContent = targetDesc + "\n\n" + (memoryBlocks ? memoryBlocks + "\n\n" : "") +
        "=== RECENT CONVERSATION ===\n" + ctx + "\n\n" +
        (input.trim() && !detectImpersonateTarget() ? "=== USER DRAFT (HIGHEST PRIORITY) ===\n" + input.trim() + "\nTreat this as instructions, dialogue fragments, required beats. You MUST include and realize everything written here.\n\n" : "") +
        "Now write the player's next message. Be specific, in-character, and consistent with the tone.";
      maxTokens = settings.waImpersonateTokens;
      temperature = 0.82;

    } else if (mode === "continue") {
      const draft  = input.trim();
      const lastAI = recentMsgs.filter(m => m.role === "assistant").slice(-1)[0]?.content || "";
      systemContent = (sysPrompt.trim() ? "=== HARD RULES (ALWAYS RESPECT) ===\n" + sysPrompt.trim() + "\n\n" : "") +
        "You are a writing assistant for collaborative roleplay. Continue the player's text SEAMLESSLY — no repetition, no preamble, no labels. Match the exact tone, style and pacing. Pick up exactly where the player left off.";
      userContent = (memoryBlocks ? memoryBlocks + "\n\n" : "") +
        (lastAI ? "Last AI response:\n" + lastAI + "\n\n" : "") +
        (draft
          ? "=== USER DRAFT (HIGHEST PRIORITY) ===\n" + draft + "\nTreat this as instructions and required beats. Continue seamlessly:"
          : "Recent context:\n" + ctx + "\n\nWrite the player's next action or dialogue:");
      maxTokens = settings.waContinueTokens;
      temperature = 0.80;

    } else if (mode === "rewrite") {
      const draft = input.trim();
      if (!draft) { setWaLoading(false); setWaMode(null); popToast("⚠ Write a skeleton first to expand"); return; }
      const { clean: skeleton, directives } = extractDirectives(draft);
      const directiveStr = directives.length ? "\nWriter directives:\n" + directives.map(d => "• " + d).join("\n") : "";
      systemContent = (sysPrompt.trim() ? "=== HARD RULES (ALWAYS RESPECT) ===\n" + sysPrompt.trim() + "\n\n" : "") +
        "You are a masterful prose writer specializing in collaborative roleplay. Your task: take the writer's SKELETON or OUTLINE and expand it into RICH, DETAILED prose. Preserve ALL information, actions, dialogue and intentions from the skeleton — nothing gets dropped. Add: sensory details, interior thoughts, atmosphere, body language, specific textures. Respect the POV and style the writer indicates. Return ONLY the expanded prose — no explanation, no preamble.";
      userContent = (memoryBlocks ? memoryBlocks + "\n\n" : "") +
        "=== RECENT CONVERSATION ===\n" + ctx + "\n\n" +
        "=== WRITER'S SKELETON ===\n" + skeleton + directiveStr + "\n\nNow expand the skeleton into full, rich prose:";
      maxTokens = settings.waExpandTokens;
      temperature = 0.78;
    }

    const payload = buildNvidiaPayload(suggModel, {
      messages: [{ role: "system", content: systemContent }, { role: "user", content: userContent }],
      maxTokens, stream: true, temperature, topP: 0.95,
      frequencyPenalty: 0.05, presencePenalty: 0.05, responseFormat: "text",
    });

    try {
      const res = await fetch(suggModel.apiUrl, {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${nvidiaKey}` },
        signal:  controller.signal,
        body:    JSON.stringify(payload),
      });
      if (!res.ok) { setWaLoading(false); popToast("⚠ Writing assist failed: HTTP " + res.status); return; }
      await streamAssistant(res, {
        onToken: (_t, full) => setWaResult(full),
        onDone:  ()         => setWaLoading(false),
      });
    } catch (e: any) {
      if (e.name !== "AbortError") popToast("⚠ Writing assist error: " + e.message);
      setWaLoading(false);
    }
  }

  // ── MEMSIGHT ──────────────────────────────────────────
  function openMemsight() {
    setMsEditSum(summary);
    setMsEditFacts(facts.split("\n").map((l) => l.trim()).filter(Boolean));
    setMsEditMsgs(messages.map((m) => ({ ...m })));
    setShowMemsight(true);
    setMsTab("recent");
  }

  function saveMemsightSummary() { setSummary(msEditSum); popToast("✓ Summary saved"); }
  function saveMemsightFacts()   { setFacts(msEditFacts.filter(Boolean).join("\n")); popToast("✓ Facts saved"); }

  function msPinToFacts(text: string) {
    const line = "- " + text.trim().replace(/^[-•]\s*/, "");
    setMsEditFacts((prev) => [...prev, line]);
    setFacts((prev) => prev ? prev + "\n" + line : line);
    popToast("✓ Pinned to facts");
  }

  function msDeleteMessage(idx: number) {
    const next = msEditMsgs.filter((_, i) => i !== idx);
    setMsEditMsgs(next);
    setMessages(next);
    popToast("✓ Message deleted");
  }

  function msUpdateMessage(idx: number, content: string) {
    setMsEditMsgs((prev) => prev.map((m, i) => i === idx ? { ...m, content } : m));
    setMessages((prev)    => prev.map((m, i) => i === idx ? { ...m, content } : m));
  }

  // ── Keyboard / input ──────────────────────────────────
  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Tab" && autoSuggest)  { e.preventDefault(); acceptAutoSuggest(); return; }
    if (e.key === "Escape") {
      if (autoSuggest || autoLoading) { e.preventDefault(); setAutoSuggest(""); autoAbortRef.current?.abort(); return; }
      if (waMode || waLoading)         { e.preventDefault(); clearWa(); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitMessage(input, messages); }
  }

  function onTaChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const val = e.target.value;
    setInput(val);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
    triggerAutocomplete(val);
  }

  function rewindTo(index: number)      { setMessages((prev) => prev.slice(0, index)); setEditingIdx(null); setEditingText(""); popToast("✓ Chat rewound"); }
  function startEditing(index: number)  { setEditingIdx(index); setEditingText(messages[index]?.content || ""); }
  function saveEditedMessage(index: number) { if (!editingText.trim()) return; submitMessage(editingText, messages.slice(0, index)); }

  // ── Render ────────────────────────────────────────────
  return (
    <div className="app">
      <style>{STYLE}</style>
      <div className="grid-bg" />

      {/* ── Header ── */}
      <header className="header">
        <div className="logo">
          <div className="logo-hex" />
          <div>
            <div className="logo-text">NCHAT</div>
            <div className="logo-sub">MULTI-MODEL ROLEPLAY</div>
          </div>
        </div>

        <div className="hdr-right">
          <div className="tmeter">
            <span className="tlabel">TOK</span>
            <div className="ttrack"><div className="tfill" style={{ width: pct + "%", background: fillColor }} /></div>
            <span className="tpct" style={{ color: fillColor }}>{pct}%</span>
          </div>

          <select className="select" value={model} onChange={(e) => setModelSafe(e.target.value)}>
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>

          <div
            className={`prov-pill ${hasKey ? "ok" : "miss"}`}
            onClick={!hasKey ? () => setShowInst(true) : undefined}
            title={hasKey ? `${modelObj.providerLabel} key present` : `${modelObj.providerLabel} key missing — click to set`}
          >
            <div className="pdot" />
            {modelObj.providerLabel}
          </div>

          <button className={`ibtn${sidebar ? " on" : ""}`}    onClick={() => setSidebar((s) => !s)}>☰ LORE</button>
          <button className={`ibtn${showInst ? " on" : ""}`}   onClick={() => setShowInst((s) => !s)}>⚙ SETTINGS</button>
          <button className={`ibtn${showNotepad ? " on" : ""}`} onClick={() => setShowNotepad((s) => !s)}>📝 NOTES</button>

          <div className="hdr-dd-wrap" onMouseLeave={() => setDdMemory(false)}>
            <button className={`ibtn${ddMemory ? " on" : ""}`} onClick={() => setDdMemory((v) => !v)}>🧠 MEMORY ▾</button>
            {ddMemory && (
              <div className="hdr-dd">
                <button className="hdr-dd-item" onClick={() => { setEditSum(summary); setShowSumModal(true); setDdMemory(false); }}>📋 Summary</button>
                <button className="hdr-dd-item" onClick={() => { setEditFacts(facts); setShowFactsModal(true); setDdMemory(false); }} disabled={!facts}>📌 Facts</button>
                <div className="hdr-dd-sep" />
                <button className="hdr-dd-item" onClick={() => { openMemsight(); setDdMemory(false); }}>🧠 MEMSIGHT</button>
                <div className="hdr-dd-sep" />
                <button className="hdr-dd-item" disabled={loading || summing} onClick={() => { doSummary(messages, true); setDdMemory(false); }}>⟳ Summarize now</button>
              </div>
            )}
          </div>

          <button className="ibtn" onClick={() => setShowDBBrowser(true)}>🗄 DB</button>
          <button className="ibtn red" onClick={() => { setMessages([]); setSummary(""); setFacts(""); setError(""); popToast("✓ Reset"); }}>✕ RESET</button>
        </div>
      </header>

      {/* ── Summary progress ── */}
      {summing && (
        <div className="sumbar">
          <div className="sumline">
            <span>PROCESSING MEMORY — SUMMARY + FACTS</span>
            <span>{sumPct}%</span>
          </div>
          <div className="sumtrack"><div className="sumfill" style={{ width: sumPct + "%" }} /></div>
        </div>
      )}

      {/* ── Body row ── */}
      <div className="body-row">

        {/* Chat list */}
        <div className="chat-list">
          <div className="cl-hdr">
            <button className="cl-new" onClick={newChat}>+ NEW CHAT</button>
          </div>
          <div className="cl-scroll">
            {chats!.map((c) =>
              confirmDelId === c.id ? (
                <div key={c.id} className="cl-confirm">
                  <span>Delete?</span>
                  <button className="cfy" onClick={() => deleteChat(c.id)}>Yes</button>
                  <button className="cfn" onClick={() => setConfirmDelId(null)}>No</button>
                </div>
              ) : (
                <div key={c.id} className={`cl-item${c.id === activeId ? " active" : ""}`}
                  onClick={() => switchChat(c.id)}
                  onDoubleClick={() => { setRenamingId(c.id); setRenameVal(c.name); }}>
                  {renamingId === c.id ? (
                    <input className="cl-rename" autoFocus value={renameVal}
                      onChange={(e) => setRenameVal(e.target.value)}
                      onBlur={() => commitRename(c.id, renameVal)}
                      onKeyDown={(e) => { if (e.key === "Enter") commitRename(c.id, renameVal); if (e.key === "Escape") setRenamingId(null); e.stopPropagation(); }}
                      onClick={(e) => e.stopPropagation()} />
                  ) : <span className="cl-name">{c.name}</span>}
                  <button className="cl-del" onClick={(e) => { e.stopPropagation(); setConfirmDelId(c.id); }}>✕</button>
                </div>
              )
            )}
          </div>
        </div>

        {/* Settings sidebar — left, Parameters-style */}
        <div className={`settings-panel${showInst ? "" : " off"}`}>
          <div className="sp-hdr">⚙ SETTINGS</div>
          <div className="sp-body">

            {/* API Keys */}
            <div className="sp-sec">
              <div className="sp-sec-title">API KEYS</div>
              {(["nvidia", "deepseek", "moonshot"] as const).map((prov) => {
                const provModels = MODELS.filter((m) => m.provider === prov);
                if (!provModels.length) return null;
                const ex      = provModels[0];
                const missing = modelObj.provider === prov && !apiKeys[prov];
                return (
                  <div key={prov} className="sp-row-col">
                    <div className="sp-row" style={{ marginBottom: 2 }}>
                      <span className="sp-label">{ex.providerLabel}</span>
                      {missing && <span className="sp-miss-badge">MISSING</span>}
                    </div>
                    <input
                      className={`sp-field${missing ? " miss" : ""}`}
                      type="password"
                      placeholder={ex.apiKeyPlaceholder}
                      value={apiKeys[prov] || ""}
                      onChange={(e) => setApiKeys((prev) => ({ ...prev, [prov]: e.target.value }))}
                    />
                    <span className="sp-help">Models: {provModels.map((m) => m.tag).join(", ")}</span>
                  </div>
                );
              })}
            </div>

            {/* Display */}
            <div className="sp-sec">
              <div className="sp-sec-title">DISPLAY</div>
              <div className="sp-row">
                <div>
                  <div className="sp-label">Autoscroll</div>
                  <div className="sp-sub">Follow latest message</div>
                </div>
                <label className="sp-switch">
                  <input type="checkbox" checked={autoScroll} onChange={(e) => { setAutoScroll(e.target.checked); autoScrollRef.current = e.target.checked; }} />
                  <span className="sp-slider" />
                </label>
              </div>
              <div className="sp-row">
                <div>
                  <div className="sp-label">Lore panel</div>
                  <div className="sp-sub">Show / hide side panel</div>
                </div>
                <label className="sp-switch">
                  <input type="checkbox" checked={sidebar} onChange={(e) => setSidebar(e.target.checked)} />
                  <span className="sp-slider" />
                </label>
              </div>
            </div>

            {/* Writing Assist */}
            <div className="sp-sec">
              <div className="sp-sec-title">WRITING ASSIST</div>
              <div className="sp-row">
                <div>
                  <div className="sp-label">WA bar</div>
                  <div className="sp-sub">Show Impersonate / Continue / Expand</div>
                </div>
                <label className="sp-switch">
                  <input type="checkbox" checked={settings.waEnabled} onChange={(e) => setSettingsValue("waEnabled", e.target.checked)} />
                  <span className="sp-slider" />
                </label>
              </div>
              <div className="sp-row-col">
                <div className="sp-label">WA model</div>
                <div className="sp-sub">Used for all writing assist</div>
                <select className="sp-select" value={settings.waModelId || SUGGESTION_MODEL_ID} onChange={(e) => setSettingsValue("waModelId", e.target.value)}>
                  {MODELS.filter(m => m.provider === "nvidia" && m.supportsStreaming).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div className="sp-row-col">
                <div className="sp-row">
                  <div className="sp-label">Impersonate tokens</div>
                  <span className="sp-val">{settings.waImpersonateTokens}</span>
                </div>
                <input className="sp-range" type="range" min="200" max="4000" step="100" value={settings.waImpersonateTokens} onChange={(e) => setSettingsValue("waImpersonateTokens", Number(e.target.value))} />
              </div>
              <div className="sp-row-col">
                <div className="sp-row">
                  <div className="sp-label">Continue tokens</div>
                  <span className="sp-val">{settings.waContinueTokens}</span>
                </div>
                <input className="sp-range" type="range" min="200" max="4000" step="100" value={settings.waContinueTokens} onChange={(e) => setSettingsValue("waContinueTokens", Number(e.target.value))} />
              </div>
              <div className="sp-row-col">
                <div className="sp-row">
                  <div className="sp-label">Expand tokens</div>
                  <span className="sp-val">{settings.waExpandTokens}</span>
                </div>
                <input className="sp-range" type="range" min="200" max="8000" step="100" value={settings.waExpandTokens} onChange={(e) => setSettingsValue("waExpandTokens", Number(e.target.value))} />
              </div>
            </div>

            {/* Autocomplete */}
            <div className="sp-sec">
              <div className="sp-sec-title">AUTOCOMPLETE</div>
              <div className="sp-row">
                <div>
                  <div className="sp-label">Enable</div>
                  <div className="sp-sub">Ghost text while typing</div>
                </div>
                <label className="sp-switch">
                  <input type="checkbox" checked={settings.autocompleteOn} onChange={(e) => setSettingsValue("autocompleteOn", e.target.checked)} />
                  <span className="sp-slider" />
                </label>
              </div>
              <div className="sp-row">
                <div>
                  <div className="sp-label">Auto (inline)</div>
                  <div className="sp-sub">Live inline ghost text toggle</div>
                </div>
                <label className="sp-switch">
                  <input type="checkbox" checked={autoEnabled} onChange={(e) => { setAutoEnabled(e.target.checked); setAutoSuggest(""); autoAbortRef.current?.abort(); }} />
                  <span className="sp-slider" />
                </label>
              </div>
              <div className="sp-row-col">
                <div className="sp-row">
                  <div className="sp-label">Debounce delay</div>
                  <span className="sp-val">{settings.autocompleteDelay}ms</span>
                </div>
                <select className="sp-select" value={settings.autocompleteDelay} onChange={(e) => setSettingsValue("autocompleteDelay", Number(e.target.value))}>
                  <option value={300}>300 ms</option>
                  <option value={500}>500 ms</option>
                  <option value={800}>800 ms</option>
                  <option value={1200}>1200 ms</option>
                </select>
              </div>
              <div className="sp-row-col">
                <div className="sp-row">
                  <div className="sp-label">Min chars to trigger</div>
                  <span className="sp-val">{settings.autocompleteMinChars}</span>
                </div>
                <input className="sp-range" type="range" min="3" max="40" step="1" value={settings.autocompleteMinChars} onChange={(e) => setSettingsValue("autocompleteMinChars", Number(e.target.value))} />
              </div>
              <div className="sp-row-col">
                <div className="sp-row">
                  <div className="sp-label">Max tokens</div>
                  <span className="sp-val">{settings.autocompleteMaxTokens}</span>
                </div>
                <input className="sp-range" type="range" min="50" max="600" step="25" value={settings.autocompleteMaxTokens} onChange={(e) => setSettingsValue("autocompleteMaxTokens", Number(e.target.value))} />
              </div>
            </div>

            {/* Memory & Generation link */}
            <div className="sp-sec">
              <div className="sp-sec-title">GENERATION & MEMORY</div>
              <div className="sp-row">
                <div>
                  <div className="sp-label">Parameters</div>
                  <div className="sp-sub">Temperature, tokens, format…</div>
                </div>
                <button className="ibtn" style={{ fontSize: 9, padding: "3px 8px" }} onClick={() => { setShowSettings(true); }}>Open ↗</button>
              </div>
            </div>

          </div>
        </div>

        {/* Lore sidebar */}
        <div className={`sidebar${sidebar ? "" : " off"}`}>
          <div className="s-section">
            <span className="s-label sys-prompt-label">⬡ SYSTEM PROMPT</span>
            <textarea className="s-ta" placeholder={"Fully replaces the default roleplay instruction.\nEmpty = built-in default is active."} value={sysPrompt} onChange={(e) => setSysPrompt(e.target.value)} rows={4} />
            <span className="s-sub">Empty = built-in default active</span>
          </div>
          <div className="s-section">
            <span className="s-label">WORLD / LORE</span>
            <textarea className="s-ta" placeholder="Describe the setting, rules, atmosphere..." value={lore} onChange={(e) => setLore(e.target.value)} rows={4} />
          </div>
          <div className="s-section">
            <span className="s-label">EXTRA INSTRUCTIONS</span>
            <textarea className="s-ta" placeholder="Extra rules for the AI — injected after characters, before facts..." value={customInstructions} onChange={(e) => setCustomInstructions(e.target.value)} rows={3} />
          </div>
          <div className="s-section">
            <span className="s-label">CHARACTERS (AI)</span>
            <div className="char-cards">
              {chars.map((c, i) => (
                <div key={c.id} className="char-card">
                  <div className="char-card-hdr"><span className="ch-num">#{i + 1}</span></div>
                  <div className="ch-row">
                    <input className="ch-inp" placeholder="Name..." value={c.name} onChange={(e) => updateChar(c.id, "name", e.target.value)} />
                    <textarea className="ch-ta" placeholder="Description, background, personality..." value={c.desc} onChange={(e) => updateChar(c.id, "desc", e.target.value)} rows={3} />
                  </div>
                  {chars.length > 1 && (
                    <div className="char-actions">
                      <button className="char-btn danger" onClick={() => removeChar(c.id)}>✕ Remove</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <button className="add-char" onClick={addChar}>+ ADD CHARACTER</button>
        </div>

        {/* Chat area */}
        <div className="chat-area">
          <div className="messages" ref={messagesRef} onScroll={() => {
            const el = messagesRef.current;
            if (!el) return;
            const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            if (!atBottom && autoScrollRef.current) { autoScrollRef.current = false; setAutoScroll(false); }
          }}>
            {hasMore && (
              <div className="load-more">
                <button className="load-more-btn" onClick={loadOlderMessages}>↑ LOAD OLDER MESSAGES</button>
              </div>
            )}

            {displayMessages.length === 0 ? (
              <div className="empty-state">
                <div className="empty-hex" />
                <div className="empty-txt">START YOUR STORY</div>
              </div>
            ) : displayMessages.map((msg, i) => {
              const isEditing    = editingIdx === i;
              const toks         = est(msg.content);
              const archiveCount = displayMessages.length - messages.length;
              const isArchived   = i < archiveCount;
              return (
                <div key={i} className={`bbl ${msg.role === "user" ? "user" : msg.role === "system" ? "system" : "ai"}`}>
                  <div className="bmeta">
                    <div className="brole">
                      <span>{msg.role === "user" ? "You" : msg.role === "system" ? "SYSTEM" : modelObj.name}</span>
                      <span className="btok" style={{ color: toks > 150 ? "#ff5050" : toks > 80 ? "#f0b800" : "#444" }}>{toks}t</span>
                    </div>
                    {msg.role !== "system" && !isArchived && (
                      <div className="btools">
                        {msg.role === "user" && <button className="btool" disabled={loading} onClick={() => startEditing(i)}>✏</button>}
                        <button className="btool danger" disabled={loading} onClick={() => rewindTo(i)}>↩</button>
                      </div>
                    )}
                  </div>
                  {isEditing ? (
                    <div className="editbox">
                      <textarea className="ta" value={editingText} onChange={(e) => setEditingText(e.target.value)} rows={3} />
                      <div className="editactions">
                        <button className="ibtn" onClick={() => { setEditingIdx(null); setEditingText(""); }}>Cancel</button>
                        <button className="ibtn on" disabled={loading} onClick={() => saveEditedMessage(i)}>Resend</button>
                      </div>
                    </div>
                  ) : (
                    <div className="bcontent">{msg.content}</div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="bbl ai">
                <div className="bmeta">
                  <div className="brole"><span>{modelObj.name}</span></div>
                  <button className="btool" onClick={abortChat}>■ STOP</button>
                </div>
                <div className="bcontent" style={{ color: "#444", fontStyle: "italic" }}>Writing…</div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {error && <div className="err-bar">{error}</div>}

          {/* WA result */}
          {(waResult || waLoading) && waMode && (
            <div className="wa-result">
              <div className="wa-result-hdr">
                <span className="wa-result-label">
                  {waMode === "impersonate" ? "✍ IMPERSONATE" : waMode === "continue" ? "→ CONTINUE" : "⟳ EXPAND"}
                  {waLoading && <span style={{ marginLeft: 8 }}><span className="wa-spinner" /></span>}
                </span>
                <div className="wa-result-actions">
                  {!waLoading && waResult && <button className="wa-accept" onClick={acceptWa}>Accept</button>}
                  <button className="wa-dismiss" onClick={clearWa}>✕</button>
                </div>
              </div>
              {waResult && <div className="wa-result-body">{waResult}</div>}
            </div>
          )}

          {/* Input area */}
          {autoEnabled && autoSuggest && (
            <div className="autosuggest" style={{ margin: "0 16px" }}>
              <span className="autosuggest-text">{autoSuggest}</span>
              <button className="autosuggest-accept" onClick={acceptAutoSuggest}>{autoLoading ? "…" : "↵ Tab"}</button>
            </div>
          )}
          <div className="iarea">
            <textarea ref={taRef} className="ta"
              placeholder="Type your action or dialogue… (Enter = send, Shift+Enter = newline, /help for commands)"
              value={input} onChange={onTaChange} onKeyDown={onKey} rows={2} disabled={loading} />
            <button className="sbtn" onClick={() => submitMessage(input, messages)} disabled={loading || !input.trim()}>
              {loading ? "…" : "SEND"}
            </button>
          </div>

          {/* WA bar */}
          {settings.waEnabled && (
            <div className="wa-bar">
              <div className="wa-left">
                <button
                  className={`wabtn${waLoading && waMode === "impersonate" ? " loading" : ""}`}
                  disabled={waLoading || loading}
                  onClick={() => waMode === "impersonate" ? clearWa() : runWa("impersonate")}
                >
                  {waLoading && waMode === "impersonate" ? <><span className="wa-spinner" /> Working…</> : "✍ IMPERSONATE"}
                </button>
                <button
                  className={`wabtn${waLoading && waMode === "continue" ? " loading" : ""}`}
                  disabled={waLoading || loading}
                  onClick={() => waMode === "continue" ? clearWa() : runWa("continue")}
                >
                  {waLoading && waMode === "continue" ? <><span className="wa-spinner" /> Working…</> : "→ CONTINUE"}
                </button>
                <button
                  className={`wabtn${waLoading && waMode === "rewrite" ? " loading" : ""}`}
                  disabled={waLoading || loading || !input.trim()}
                  onClick={() => waMode === "rewrite" ? clearWa() : runWa("rewrite")}
                >
                  {waLoading && waMode === "rewrite" ? <><span className="wa-spinner" /> Working…</> : "⟳ EXPAND"}
                </button>
                <button
                  className={`wabtn${autoEnabled ? " on" : ""}`}
                  onClick={() => { setAutoEnabled((v) => !v); setAutoSuggest(""); autoAbortRef.current?.abort(); }}
                >
                  {autoEnabled ? "AUTO ✓" : "AUTO ✕"}
                </button>
              </div>
              <button className="wabtn-params" onClick={() => setShowSettings(true)}>⚙ PARAMS</button>
            </div>
          )}

          <div className="hint">{rawToks} / {settings.rawWindow} tok · {pct}% · {modelObj.tag}</div>
        </div>
      </div>

      {/* ── Notepad — OUTSIDE body-row ── */}
      {showNotepad && (
        <div className="np-panel">
          <div className="np-hdr">
            <span className="np-title">📝 NOTES</span>
            <button className="ibtn" onClick={() => setShowNotepad(false)}>✕</button>
          </div>
          <textarea className="np-ta" value={notepadText} onChange={(e) => setNotepadText(e.target.value)} placeholder="Write your notes here… (auto-saved, persistent)" rows={12} />
          <div className="np-foot">AUTO-SAVED · LOCAL · PERSISTENT</div>
        </div>
      )}

      {/* ── Parameters drawer (right) ── */}
      {showSettings && (
        <>
          <div className="drawer-overlay" onClick={() => setShowSettings(false)} />
          <aside className="drawer">
            <div className="drawer-hdr">
              <span className="drawer-title">⚙ PARAMETERS</span>
              <button className="ibtn" onClick={() => setShowSettings(false)}>✕</button>
            </div>
            <div className="drawer-body">
              <div className="dsec">
                <div className="dttl">GENERATION</div>
                <div className="frow">
                  <label className="flabel"><span>Max tokens</span><span className="kv">{effectiveGen.maxTokens}</span></label>
                  <input className="field" type="number" min="64" max={modelObj.maxOutputTokens} value={generation.maxTokens} onChange={(e) => updateGeneration("maxTokens", clamp(Number(e.target.value), 64, modelObj.maxOutputTokens))} />
                  <span className="fhelp">Max for this model: {modelObj.maxOutputTokens}</span>
                </div>
                <div className="frow">
                  <label className="flabel"><span>Temperature mode</span></label>
                  <div className="seg">
                    {["adaptive", "manual"].map((mode) => (
                      <button key={mode} className={`ibtn${generation.temperatureMode === mode ? " on" : ""}`} disabled={!modelObj.supportsCustomSampling} onClick={() => updateGeneration("temperatureMode", mode)}>
                        {mode === "adaptive" ? "Adaptive" : "Manual"}
                      </button>
                    ))}
                  </div>
                </div>
                {generation.temperatureMode === "manual" && (
                  <div className="frow">
                    <label className="flabel"><span>Temperature</span><span className="kv">{effectiveGen.temperature.toFixed(2)}</span></label>
                    <input className="range" type="range" min="0" max="1.2" step="0.01" value={effectiveGen.temperature} disabled={!modelObj.supportsCustomSampling} onChange={(e) => updateGeneration("temperature", Number(e.target.value))} />
                    {!modelObj.supportsCustomSampling && <div className="fhelp warn">Temperature is fixed by {modelObj.providerLabel} for this model.</div>}
                  </div>
                )}
                <div className="frow">
                  <label className="flabel"><span>Top P</span><span className="kv">{effectiveGen.topP.toFixed(2)}</span></label>
                  <input className="range" type="range" min="0" max="1" step="0.01" value={effectiveGen.topP} disabled={!modelObj.supportsCustomSampling} onChange={(e) => updateGeneration("topP", Number(e.target.value))} />
                </div>
                <div className="frow">
                  <label className="flabel"><span>Frequency Penalty</span><span className="kv">{effectiveGen.frequencyPenalty.toFixed(2)}</span></label>
                  <input className="range" type="range" min="0" max="2" step="0.01" value={effectiveGen.frequencyPenalty} disabled={!modelObj.supportsCustomSampling} onChange={(e) => updateGeneration("frequencyPenalty", Number(e.target.value))} />
                </div>
                <div className="frow">
                  <label className="flabel"><span>Presence Penalty</span><span className="kv">{effectiveGen.presencePenalty.toFixed(2)}</span></label>
                  <input className="range" type="range" min="0" max="2" step="0.01" value={effectiveGen.presencePenalty} disabled={!modelObj.supportsCustomSampling} onChange={(e) => updateGeneration("presencePenalty", Number(e.target.value))} />
                </div>
                <div className="frow">
                  <label className="flabel"><span>Response format</span></label>
                  <select className="field" value={generation.responseFormat} disabled={!modelObj.supportsResponseFormat} onChange={(e) => updateGeneration("responseFormat", e.target.value)}>
                    <option value="text">Text</option><option value="json">JSON</option>
                  </select>
                </div>
                <div className="tog">
                  <div>
                    <div className="flabel"><span>Thinking</span><span className="kv">{effectiveThinking ? "on" : "off"}</span></div>
                    <div className="fhelp">
                      {modelObj.alwaysThinking ? `${modelObj.name} always thinks — toggle locked.` : modelObj.supportsThinkingParam ? "Request parameter controls thinking mode." : modelObj.thinkingSwapPair ? "Swaps between instruct and thinking variant of the model." : "This model does not support a thinking toggle."}
                    </div>
                  </div>
                  <label className="switch">
                    <input type="checkbox" checked={effectiveThinking} disabled={modelObj.alwaysThinking || (!modelObj.supportsThinkingParam && !modelObj.thinkingSwapPair)} onChange={(e) => toggleThinking(e.target.checked)} />
                    <span className="slider" />
                  </label>
                </div>
                <div className="tog">
                  <div>
                    <div className="flabel"><span>Streaming</span><span className="kv">{generation.streamingEnabled ? "on" : "off"}</span></div>
                    <div className="fhelp">{!modelObj.supportsStreaming ? `Streaming not supported for ${modelObj.name}.` : "Sends live delta updates. Falls back to non-streaming automatically if stream is empty."}</div>
                  </div>
                  <label className="switch">
                    <input type="checkbox" checked={generation.streamingEnabled} disabled={!modelObj.supportsStreaming} onChange={(e) => updateGeneration("streamingEnabled", e.target.checked)} />
                    <span className="slider" />
                  </label>
                </div>
                <div className="frow">
                  <label className="flabel"><span>Stop</span><span className="kv">{stopHint}</span></label>
                  <textarea className="stop-input" rows={3} placeholder="e.g. ---, [END], next line..." value={generation.stopText} onChange={(e) => updateGeneration("stopText", e.target.value)} />
                </div>
              </div>

              <div className="dsec">
                <div className="dttl">MEMORY & PROMPTING</div>
                <div className="frow">
                  <label className="flabel"><span>Context window</span><span className="kv">{settings.rawWindow}</span></label>
                  <input className="field" type="number" min="4000" max="128000" value={settings.rawWindow} onChange={(e) => setSettingsValue("rawWindow", Number(e.target.value))} />
                </div>
                <div className="frow">
                  <label className="flabel"><span>Summary trigger</span><span className="kv">{settings.summaryTrigger.toFixed(2)}</span></label>
                  <input className="range" type="range" min="0.5" max="0.8" step="0.01" value={settings.summaryTrigger} onChange={(e) => setSettingsValue("summaryTrigger", Number(e.target.value))} />
                </div>
                <div className="frow">
                  <label className="flabel"><span>Post-trim target</span><span className="kv">{settings.postTrim}</span></label>
                  <input className="field" type="number" min="1000" max="64000" value={settings.postTrim} onChange={(e) => setSettingsValue("postTrim", Number(e.target.value))} />
                </div>
              </div>
            </div>
            <div className="drawer-foot">
              <button className="ibtn" onClick={() => setShowSettings(false)}>Close</button>
            </div>
          </aside>
        </>
      )}

      {/* ── Summary modal ── */}
      {showSumModal && (
        <div className="overlay" onClick={() => setShowSumModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="mhdr"><span className="mhdr-title">📋 STORY SUMMARY — LAYER 2</span><button className="mhdr-close" onClick={() => setShowSumModal(false)}>✕</button></div>
            <div className="mbody">
              <textarea className="m-ta" value={editSum} onChange={(e) => setEditSum(e.target.value)} placeholder="No summary yet. Use Memory → Summarize now." rows={12} />
              <div className="m-hint">AI-generated · editable · injected as [STORY SO FAR] in system prompt</div>
            </div>
            <div className="mfoot">
              <button className="ibtn" onClick={() => setShowSumModal(false)}>Cancel</button>
              <button className="ibtn on" onClick={() => { setSummary(editSum); setShowSumModal(false); popToast("✓ Summary saved"); }}>✓ Save</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Facts modal ── */}
      {showFactsModal && (
        <div className="overlay" onClick={() => setShowFactsModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="mhdr"><span className="mhdr-title">📌 CANON FACTS — LAYER 3</span><button className="mhdr-close" onClick={() => setShowFactsModal(false)}>✕</button></div>
            <div className="mbody">
              <textarea className="m-ta" value={editFacts} onChange={(e) => setEditFacts(e.target.value)} placeholder={"[FACTS]\n- One fact per line\n\n[RELATIONSHIPS]\n- One relationship per line"} rows={12} />
              <div className="m-hint">Auto-extracted during summarization · [FACTS] and [RELATIONSHIPS] · manually editable</div>
            </div>
            <div className="mfoot">
              <button className="ibtn" onClick={() => setShowFactsModal(false)}>Cancel</button>
              <button className="ibtn on" onClick={() => { setFacts(editFacts); setShowFactsModal(false); popToast("✓ Facts saved"); }}>✓ Save</button>
            </div>
          </div>
        </div>
      )}

      {/* ── DB Browser ── */}
      {showDBBrowser && <DBBrowser onClose={() => setShowDBBrowser(false)} />}

      {/* ── MEMSIGHT panel (reworked) ── */}
      {showMemsight && (
        <>
          <div className="drawer-overlay" onClick={() => setShowMemsight(false)} />
          <div className="ms-panel">
            <div className="ms-hdr">
              <div className="ms-hdr-left">
                <span className="ms-title">🧠 MEMSIGHT</span>
                <span className="ms-meta">
                  {msEditMsgs.length} messages · {est(msEditSum)} sum tokens · {est(msEditFacts.join("\n"))} fact tokens
                </span>
              </div>
              <button className="ibtn" onClick={() => setShowMemsight(false)}>✕</button>
            </div>

            <div className="ms-tabs">
              {[["recent","RECENT"],["summary","SUMMARY"],["facts","FACTS"],["chars","CHARS"],["world","WORLD"]].map(([id, lbl]) => (
                <button key={id} className={`ms-tab${msTab === id ? " on" : ""}`} onClick={() => setMsTab(id)}>{lbl}</button>
              ))}
            </div>

            <div className="ms-body">

              {/* RECENT */}
              {msTab === "recent" && (
                <>
                  <div className="ms-section-label">ACTIVE WINDOW — {msEditMsgs.length} messages in context</div>
                  {msEditMsgs.length === 0 && <div className="ms-empty">No messages in window</div>}
                  {msEditMsgs.map((msg, i) => (
                    <div key={i} className={`ms-msg-card ${msg.role === "user" ? "user" : msg.role === "system" ? "system" : ""}`}>
                      <div className="ms-msg-card-hdr">
                        <span className="ms-msg-role">{msg.role === "user" ? "PLAYER" : msg.role === "system" ? "SYSTEM" : "AI"}</span>
                        <span className="ms-msg-toks">{est(msg.content)}t</span>
                        <div className="ms-msg-tools">
                          <button className="ms-btn pin" title="Pin to Facts" onClick={() => msPinToFacts(msg.content.slice(0, 120))}>📌</button>
                          <button className="ms-btn danger" title="Delete" onClick={() => msDeleteMessage(i)}>✕</button>
                        </div>
                      </div>
                      <div
                        className="ms-msg-body"
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => msUpdateMessage(i, e.currentTarget.textContent || "")}
                      >
                        {msg.content}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* SUMMARY */}
              {msTab === "summary" && (
                <>
                  <div className="ms-section-label">STORY SUMMARY — LAYER 2 · {est(msEditSum)} tokens</div>
                  <textarea className="ms-ta" rows={14} value={msEditSum} onChange={(e) => setMsEditSum(e.target.value)} placeholder="No summary yet." />
                  <div className="ms-action-row">
                    <button className="ms-btn danger" onClick={() => { setMsEditSum(""); setSummary(""); popToast("✓ Summary cleared"); }}>Clear</button>
                    <button className="ms-btn" disabled={loading || summing} onClick={() => { doSummary(messages, true); popToast("⟳ Summarizing…"); }}>⟳ Generate</button>
                    <button className="ms-btn primary" onClick={saveMemsightSummary}>✓ Save</button>
                  </div>
                </>
              )}

              {/* FACTS */}
              {msTab === "facts" && (
                <>
                  <div className="ms-section-label">CANON FACTS — LAYER 3 · {msEditFacts.length} entries</div>
                  <div className="ms-fact-list">
                    {msEditFacts.map((f, i) => (
                      <div key={i} className="ms-fact-row">
                        <input className="ms-fact-inp" value={f} onChange={(e) => setMsEditFacts((prev) => prev.map((x, j) => j === i ? e.target.value : x))} />
                        <button className="ms-btn danger" onClick={() => setMsEditFacts((prev) => prev.filter((_, j) => j !== i))}>✕</button>
                      </div>
                    ))}
                    <button className="ms-add" onClick={() => setMsEditFacts((prev) => [...prev, "- "])}>+ Add fact</button>
                  </div>
                  <div className="ms-action-row">
                    <button className="ms-btn primary" onClick={saveMemsightFacts}>✓ Save facts</button>
                  </div>
                </>
              )}

              {/* CHARS */}
              {msTab === "chars" && (
                <>
                  <div className="ms-section-label">CHARACTERS — edit directly here or via LORE panel</div>
                  {chars.filter((c) => c.name.trim()).length === 0 && <div className="ms-empty">No characters defined. Add them in the LORE panel.</div>}
                  {chars.filter((c) => c.name.trim()).map((c, i) => (
                    <div key={c.id}>
                      <div className="ms-section-label" style={{ marginTop: i > 0 ? 12 : 0 }}>#{i + 1} {c.name}</div>
                      <textarea className="ms-ta" rows={3} value={c.desc} onChange={(e) => updateChar(c.id, "desc", e.target.value)} placeholder="(no description)" />
                    </div>
                  ))}
                </>
              )}

              {/* WORLD */}
              {msTab === "world" && (
                <>
                  <div className="ms-section-label">WORLD / LORE — LAYER 3</div>
                  <textarea className="ms-ta" rows={8} value={lore} onChange={(e) => setLore(e.target.value)} placeholder="Describe the setting, rules, atmosphere…" />
                  <div className="ms-section-label" style={{ marginTop: 12 }}>EXTRA INSTRUCTIONS</div>
                  <textarea className="ms-ta" rows={4} value={customInstructions} onChange={(e) => setCustomInstructions(e.target.value)} placeholder="Extra rules for the AI…" />
                </>
              )}

            </div>

            <div className="ms-foot">
              <span className="ms-foot-left">All edits apply immediately</span>
              <div className="ms-foot-right">
                <button className="ms-btn" onClick={() => setShowMemsight(false)}>Close</button>
                <button className="ms-btn primary" onClick={forceSaveNow}>💾 Save to memory</button>
              </div>
            </div>
          </div>
        </>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
