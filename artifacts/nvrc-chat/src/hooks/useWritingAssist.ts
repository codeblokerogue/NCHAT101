import { useState, useRef, useCallback } from "react";
import type { RP, ChatMsg, Character } from "../db";
import { buildWAPrompt, buildAutocompletePrompt } from "../lib/prompt";
import { buildNvidiaPayload, streamResponse } from "../lib/api";
import { getModel, WA_MODEL_ID } from "../lib/models";

export type WAMode = "impersonate" | "continue" | "expand";

export interface UseWritingAssistReturn {
  suggestion: string;
  loading: boolean;
  autoSuggest: string;
  autoLoading: boolean;
  autoEnabled: boolean;
  setAutoEnabled: (v: boolean) => void;
  run: (mode: WAMode) => void;
  accept: () => void;
  clear: () => void;
  acceptAuto: () => void;
  clearAuto: () => void;
  triggerAuto: (input: string) => void;
  waMode: WAMode | null;
}

interface UseWritingAssistOptions {
  rp: RP | undefined;
  chars: Character[];
  recentMsgs: ChatMsg[];
  input: string;
  setInput: (v: string | ((prev: string) => string)) => void;
  nvidiaKey: string;
}

export function useWritingAssist({
  rp, chars, recentMsgs, input, setInput, nvidiaKey,
}: UseWritingAssistOptions): UseWritingAssistReturn {
  const [suggestion, setSuggestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [waMode, setWaMode] = useState<WAMode | null>(null);

  const [autoSuggest, setAutoSuggest] = useState("");
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(true);

  const waAbortRef = useRef<AbortController | null>(null);
  const autoAbortRef = useRef<AbortController | null>(null);
  const autoDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    waAbortRef.current?.abort();
    setWaMode(null);
    setSuggestion("");
    setLoading(false);
  }, []);

  const clearAuto = useCallback(() => {
    autoAbortRef.current?.abort();
    clearTimeout(autoDebounceRef.current!);
    setAutoSuggest("");
    setAutoLoading(false);
  }, []);

  const accept = useCallback(() => {
    if (!suggestion) return;
    if (waMode === "impersonate") {
      setInput(suggestion);
    } else if (waMode === "continue") {
      setInput((prev) => prev ? prev + " " + suggestion : suggestion);
    } else if (waMode === "expand") {
      setInput(suggestion);
    }
    clear();
  }, [suggestion, waMode, setInput, clear]);

  const acceptAuto = useCallback(() => {
    if (!autoSuggest) return;
    autoAbortRef.current?.abort();
    setInput((prev) => {
      const base = prev.trimEnd();
      return base ? base + " " + autoSuggest.trimStart() : autoSuggest;
    });
    setAutoSuggest("");
    setAutoLoading(false);
  }, [autoSuggest, setInput]);

  const run = useCallback(async (mode: WAMode) => {
    if (!rp || !nvidiaKey) return;
    waAbortRef.current?.abort();
    const controller = new AbortController();
    waAbortRef.current = controller;

    setWaMode(mode);
    setSuggestion("");
    setLoading(true);

    const waModel = getModel(WA_MODEL_ID);
    const { system, user, maxTokens, temperature } = buildWAPrompt(mode, input, recentMsgs, rp, chars);

    const payload = buildNvidiaPayload(waModel, {
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      maxTokens,
      stream: true,
      temperature,
      topP: 0.95,
      frequencyPenalty: 0.05,
      presencePenalty: 0.05,
      responseFormat: "text",
    });

    try {
      const res = await fetch(waModel.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${nvidiaKey}` },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });
      if (!res.ok) { setLoading(false); return; }
      await streamResponse(res, {
        onToken: (_, full) => setSuggestion(full),
        onDone: () => setLoading(false),
      });
    } catch (e: unknown) {
      if (e instanceof Error && e.name !== "AbortError") setLoading(false);
      setLoading(false);
    }
  }, [rp, chars, recentMsgs, input, nvidiaKey]);

  const runAuto = useCallback(async (currentInput: string) => {
    if (!rp || !nvidiaKey || !currentInput.trim() || currentInput.length < 12) return;
    autoAbortRef.current?.abort();
    const controller = new AbortController();
    autoAbortRef.current = controller;

    setAutoLoading(true);
    setAutoSuggest("");

    const waModel = getModel(WA_MODEL_ID);
    const { system, user } = buildAutocompletePrompt(currentInput, recentMsgs, rp, chars);

    const payload = buildNvidiaPayload(waModel, {
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      maxTokens: 250,
      stream: true,
      temperature: 0.72,
      topP: 0.95,
      responseFormat: "text",
    });

    try {
      const res = await fetch(waModel.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${nvidiaKey}` },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });
      if (!res.ok) { setAutoLoading(false); return; }
      await streamResponse(res, {
        onToken: (_, full) => setAutoSuggest(full),
        onDone: () => setAutoLoading(false),
      });
    } catch (e: unknown) {
      if (e instanceof Error && e.name !== "AbortError") setAutoLoading(false);
      setAutoLoading(false);
    }
  }, [rp, chars, recentMsgs, nvidiaKey]);

  const triggerAuto = useCallback((val: string) => {
    clearTimeout(autoDebounceRef.current!);
    setAutoSuggest("");
    if (!val.trim() || val.length < 12 || !autoEnabled || !nvidiaKey) {
      setAutoLoading(false);
      return;
    }
    autoDebounceRef.current = setTimeout(() => runAuto(val), 500);
  }, [autoEnabled, nvidiaKey, runAuto]);

  return { suggestion, loading, autoSuggest, autoLoading, autoEnabled, setAutoEnabled, run, accept, clear, acceptAuto, clearAuto, triggerAuto, waMode };
}
