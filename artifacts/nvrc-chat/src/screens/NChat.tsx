import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useRP, useCharactersByIds, useWorld } from "../hooks/useDB";
import { useMessages } from "../hooks/useMessages";
import { useWritingAssist } from "../hooks/useWritingAssist";
import {
  db, addMessage, deleteMessage, setSetting, getApiKeys,
  DEFAULT_GENERATION,
} from "../db";
import type { ChatMsg, RP } from "../db";
import { build4LayerPrompt, buildSummarizationPrompt, parseSummarizationResponse } from "../lib/prompt";
import { buildPayload, executeRequest, streamResponse, extractContent, categorizeError, getThinkingEnabled } from "../lib/api";
import { MODELS, DEFAULT_MODEL, getModel, getProviderKey } from "../lib/models";
import { est, similarity, fmtTime } from "../lib/utils";

const S = `
.nchat{display:flex;flex-direction:column;height:100vh;background:#0a0a0a;overflow:hidden;}
.nchat-topbar{display:flex;align-items:center;gap:8px;padding:8px 14px;border-bottom:1px solid rgba(118,185,0,.12);background:rgba(10,10,10,.98);flex-shrink:0;position:relative;z-index:10;flex-wrap:nowrap;}
.nc-rp-name{font-family:'Space Mono',monospace;font-size:11px;color:#a0c860;letter-spacing:.5px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nc-stat{font-family:'Space Mono',monospace;font-size:9px;color:#444;letter-spacing:.5px;white-space:nowrap;}
.nc-meter{display:flex;align-items:center;gap:5px;}
.nc-track{width:60px;height:5px;background:#1a1a1a;border-radius:3px;overflow:hidden;border:1px solid #222;}
.nc-fill{height:100%;border-radius:3px;transition:width .5s,background .5s;}
.nc-pct{font-family:'Space Mono',monospace;font-size:9px;width:26px;text-align:right;}
.nc-body{display:flex;flex:1;overflow:hidden;}
.nc-controls{width:260px;border-right:1px solid rgba(118,185,0,.1);background:#0d0d0d;display:flex;flex-direction:column;overflow:hidden;flex-shrink:0;transition:width .2s,opacity .2s;}
.nc-controls.off{width:0;opacity:0;overflow:hidden;pointer-events:none;}
.nc-ctrl-hdr{padding:10px 12px 8px;border-bottom:1px solid rgba(118,185,0,.08);font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1.5px;flex-shrink:0;}
.nc-ctrl-body{flex:1;overflow-y:auto;padding:0 12px 12px;}
.nc-ctrl-body::-webkit-scrollbar{width:3px;}
.nc-ctrl-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.nc-ctrl-sec{padding:10px 0 6px;border-bottom:1px solid rgba(118,185,0,.05);}
.nc-ctrl-sec:last-child{border-bottom:none;}
.nc-ctrl-label{font-family:'Space Mono',monospace;font-size:8px;color:#555;letter-spacing:1px;margin-bottom:5px;display:block;}
.nc-ctrl-ta{width:100%;background:#111;border:1px solid rgba(118,185,0,.1);color:#bbb;padding:7px 8px;border-radius:5px;font-size:11px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;min-height:60px;line-height:1.5;}
.nc-ctrl-ta:focus{border-color:rgba(118,185,0,.3);}
.nc-ctrl-ta::placeholder{color:#2a2a2a;}
.nc-chat{flex:1;display:flex;flex-direction:column;overflow:hidden;position:relative;}
.nc-msgs{flex:1;overflow-y:auto;padding:16px 14px 10px;display:flex;flex-direction:column;gap:12px;}
.nc-msgs::-webkit-scrollbar{width:4px;}
.nc-msgs::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.load-more{display:flex;justify-content:center;padding:4px 0 8px;}
.load-btn{background:transparent;border:1px solid rgba(118,185,0,.18);color:#76b900;font-family:'Space Mono',monospace;font-size:9px;letter-spacing:1px;padding:5px 14px;border-radius:20px;cursor:pointer;transition:all .2s;}
.load-btn:hover{border-color:#76b900;background:rgba(118,185,0,.07);}
.load-btn:disabled{opacity:.4;cursor:not-allowed;}
.bbl{display:flex;flex-direction:column;max-width:84%;position:relative;}
.bbl.user{align-self:flex-end;}
.bbl.assistant{align-self:flex-start;}
.bbl.system{align-self:center;max-width:90%;}
.bmeta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px;}
.brole{font-family:'Space Mono',monospace;font-size:9px;color:#444;letter-spacing:.5px;}
.bbl.user .brole{color:#76b900;justify-content:flex-end;}
.bbl.system .brole{color:#f0b800;}
.btools{display:flex;gap:4px;opacity:0;transition:opacity .15s;}
.bbl:hover .btools{opacity:1;}
.btool{background:transparent;border:1px solid rgba(255,255,255,.07);border-radius:4px;color:#555;font-family:'Space Mono',monospace;font-size:9px;padding:2px 5px;cursor:pointer;transition:all .15s;}
.btool:hover{border-color:#76b900;color:#76b900;}
.btool.danger:hover{border-color:#ff5050;color:#ff5050;}
.bcontent{padding:10px 13px;border-radius:8px;font-size:13px;line-height:1.65;white-space:pre-wrap;word-break:break-word;}
.bbl.user .bcontent{background:rgba(118,185,0,.09);border:1px solid rgba(118,185,0,.18);color:#d8f0a0;border-radius:8px 8px 2px 8px;}
.bbl.assistant .bcontent{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);color:#d8d8d8;border-radius:8px 8px 8px 2px;}
.bbl.system .bcontent{background:rgba(240,184,0,.04);border:1px solid rgba(240,184,0,.15);color:#c8a800;font-family:'Space Mono',monospace;font-size:11px;border-radius:6px;}
.streaming{border-color:rgba(118,185,0,.3) !important;animation:blink-border 1s ease-in-out infinite;}
@keyframes blink-border{0%,100%{border-color:rgba(118,185,0,.25);}50%{border-color:rgba(118,185,0,.5);}}
.editbox{display:flex;flex-direction:column;gap:6px;background:rgba(255,255,255,.02);border:1px solid rgba(118,185,0,.12);padding:10px;border-radius:8px;}
.edit-ta{width:100%;background:#0d0d0d;border:1px solid rgba(118,185,0,.12);color:#e0e0e0;padding:8px 10px;border-radius:6px;font-size:13px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;min-height:80px;max-height:200px;line-height:1.55;}
.edit-ta:focus{border-color:rgba(118,185,0,.35);}
.edit-actions{display:flex;gap:6px;justify-content:flex-end;}
.nc-iarea{padding:8px 14px 8px;border-top:1px solid rgba(118,185,0,.08);background:rgba(9,9,9,.98);display:flex;gap:8px;align-items:flex-end;flex-shrink:0;}
.nc-ta{flex:1;background:#111;border:1px solid rgba(118,185,0,.14);color:#e0e0e0;padding:9px 12px;border-radius:8px;font-size:13px;font-family:'DM Sans',sans-serif;resize:none;outline:none;line-height:1.5;max-height:160px;overflow-y:auto;}
.nc-ta:focus{border-color:rgba(118,185,0,.35);}
.nc-ta::placeholder{color:#2a2a2a;}
.ghost-hint{font-size:13px;padding:6px 12px;margin-bottom:0;color:rgba(118,185,0,.4);background:rgba(118,185,0,.02);border:1px solid rgba(118,185,0,.08);border-radius:6px 6px 0 0;border-bottom:none;white-space:pre-wrap;word-break:break-word;line-height:1.5;font-family:'DM Sans',sans-serif;display:flex;gap:8px;align-items:flex-start;flex-shrink:0;}
.ghost-txt{flex:1;overflow:hidden;max-height:60px;}
.ghost-tab{flex-shrink:0;background:transparent;border:1px solid rgba(118,185,0,.18);color:rgba(118,185,0,.5);font-family:'Space Mono',monospace;font-size:9px;padding:2px 6px;border-radius:4px;cursor:pointer;transition:all .15s;}
.ghost-tab:hover{border-color:#76b900;color:#76b900;}
.sbtn{background:#76b900;border:none;color:#0a0a0a;padding:9px 16px;border-radius:8px;font-family:'Space Mono',monospace;font-size:11px;font-weight:700;cursor:pointer;transition:all .2s;flex-shrink:0;height:40px;}
.sbtn:hover:not(:disabled){background:#8fd400;box-shadow:0 0 10px rgba(118,185,0,.3);}
.sbtn:disabled{opacity:.4;cursor:not-allowed;}
.sbtn.stop{background:rgba(255,80,80,.15);border:1px solid rgba(255,80,80,.3);color:#ff7070;}
.sbtn.stop:hover{background:rgba(255,80,80,.25);}
.wa-bar{display:flex;align-items:center;gap:5px;padding:5px 14px 8px;background:rgba(9,9,9,.98);border-top:1px solid rgba(118,185,0,.04);flex-shrink:0;}
.wabtn{background:transparent;border:1px solid rgba(255,255,255,.07);color:#555;padding:4px 9px;border-radius:6px;font-family:'Space Mono',monospace;font-size:9px;letter-spacing:.5px;cursor:pointer;transition:all .18s;white-space:nowrap;display:flex;align-items:center;gap:4px;}
.wabtn:hover:not(:disabled){border-color:#76b900;color:#76b900;}
.wabtn.on{border-color:rgba(118,185,0,.35);color:#76b900;background:rgba(118,185,0,.06);}
.wabtn:disabled{opacity:.3;cursor:not-allowed;}
.wa-dot{width:5px;height:5px;border-radius:50%;background:currentColor;flex-shrink:0;}
.wa-suggestion{margin:0 14px 6px;background:rgba(118,185,0,.04);border:1px solid rgba(118,185,0,.15);border-radius:8px;overflow:hidden;flex-shrink:0;}
.wa-sug-hdr{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;border-bottom:1px solid rgba(118,185,0,.08);background:rgba(118,185,0,.02);}
.wa-sug-label{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1px;}
.wa-sug-actions{display:flex;gap:5px;}
.wa-sug-body{padding:8px 12px;font-size:13px;font-family:'DM Sans',sans-serif;color:#c8e090;line-height:1.6;white-space:pre-wrap;word-break:break-word;max-height:140px;overflow-y:auto;}
.wa-accept{background:rgba(118,185,0,.12);border:1px solid rgba(118,185,0,.25);color:#76b900;font-family:'Space Mono',monospace;font-size:9px;padding:2px 8px;border-radius:4px;cursor:pointer;transition:all .15s;}
.wa-accept:hover{background:rgba(118,185,0,.22);}
.wa-dismiss{background:transparent;border:1px solid rgba(255,255,255,.07);color:#444;font-family:'Space Mono',monospace;font-size:9px;padding:2px 6px;border-radius:4px;cursor:pointer;}
.wa-dismiss:hover{border-color:#ff5050;color:#ff5050;}
.summary-overlay{position:fixed;inset:0;background:rgba(0,0,0,.8);backdrop-filter:blur(4px);z-index:50;display:flex;align-items:center;justify-content:center;}
.summary-panel{background:#111;border:1px solid rgba(118,185,0,.2);border-radius:10px;width:600px;max-width:95vw;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.8);}
.jump-input{background:#111;border:1px solid rgba(118,185,0,.2);color:#76b900;padding:4px 8px;border-radius:5px;font-family:'Space Mono',monospace;font-size:10px;width:70px;outline:none;}
.jump-input:focus{border-color:#76b900;}
.nc-topbar-grid{position:fixed;inset:0;pointer-events:none;z-index:0;background-image:linear-gradient(rgba(118,185,0,.02) 1px,transparent 1px),linear-gradient(90deg,rgba(118,185,0,.02) 1px,transparent 1px);background-size:40px 40px;}
.summing-bar{padding:6px 14px;background:rgba(118,185,0,.04);border-top:1px solid rgba(118,185,0,.06);font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1px;flex-shrink:0;}
.nc-fact-row{display:flex;gap:5px;align-items:center;margin-bottom:4px;}
.nc-fact-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.1);color:#ccc;padding:4px 7px;border-radius:5px;font-size:11px;font-family:'DM Sans',sans-serif;outline:none;}
.nc-fact-inp:focus{border-color:rgba(118,185,0,.3);}
.nc-fact-add{background:transparent;border:1px dashed rgba(118,185,0,.15);color:#555;font-family:'Space Mono',monospace;font-size:8px;padding:4px;border-radius:4px;cursor:pointer;width:100%;margin-top:3px;transition:all .2s;}
.nc-fact-add:hover{border-color:#76b900;color:#76b900;}
`;

const MAX_BUDGET = 8000;

export default function NChat() {
  const { rpId: rpIdStr } = useParams<{ rpId: string }>();
  const rpId = Number(rpIdStr);
  const navigate = useNavigate();

  const rp = useRP(rpId);
  const chars = useCharactersByIds(rp?.charIds || []);
  const world = useWorld(rp?.worldId);
  const { allMessages, loadEarlier, hasMore, loadingMore } = useMessages(rpId);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [apiKeys, setApiKeys] = useState({ nvidia: "", deepseek: "", moonshot: "" });
  const [controlsOpen, setControlsOpen] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [summing, setSumming] = useState(false);
  const [toast, setToast] = useState("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [jumpVal, setJumpVal] = useState("");
  const [model, setModel] = useState(DEFAULT_MODEL);

  const [localSysPrompt, setLocalSysPrompt] = useState("");
  const [localLore, setLocalLore] = useState("");
  const [localFacts, setLocalFacts] = useState<string[]>([]);
  const [localSummary, setLocalSummary] = useState("");
  const [localInstructions, setLocalInstructions] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const msgsRef = useRef<HTMLDivElement | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoScrollRef = useRef(true);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    clearTimeout(toastTimer.current!);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  };

  useEffect(() => {
    getApiKeys().then(setApiKeys);
  }, []);

  useEffect(() => {
    if (!rp) return;
    setModel(rp.model || DEFAULT_MODEL);
    setLocalSysPrompt(rp.sysPrompt || "");
    setLocalLore(rp.lore || "");
    setLocalFacts(rp.facts || []);
    setLocalSummary(rp.summary || "");
    setLocalInstructions(rp.customInstructions || "");
  }, [rp?.id]);

  useEffect(() => {
    if (!autoScrollRef.current) return;
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  }, [allMessages.length, loading]);

  useEffect(() => {
    setSetting("lastRpId", rpId);
  }, [rpId]);

  const debounceRPSave = useCallback((updates: Partial<RP>) => {
    clearTimeout(saveTimer.current!);
    saveTimer.current = setTimeout(async () => {
      if (rpId) await db.rps.update(rpId, { ...updates, lastActive: Date.now() });
    }, 400);
  }, [rpId]);

  const activeModelObj = getModel(model);
  const activeKey = getProviderKey(activeModelObj, apiKeys);
  const hasKey = !!activeKey.trim();

  const recentMsgs = allMessages.slice(-16);

  const wa = useWritingAssist({
    rp: rp ? { ...rp, model, sysPrompt: localSysPrompt, lore: localLore, facts: localFacts, summary: localSummary, customInstructions: localInstructions } : undefined,
    chars,
    recentMsgs,
    input,
    setInput,
    nvidiaKey: apiKeys.nvidia,
  });

  const currentTokens = recentMsgs.reduce((s, m) => s + est(m.content), 0);
  const pct = Math.min(100, Math.round((currentTokens / MAX_BUDGET) * 100));
  const fillColor = pct > 80 ? "#ff5050" : pct > 55 ? "#f0b800" : "#76b900";
  const totalTurns = rp?.totalTurns || 0;
  const displayTurnCount = Math.ceil(allMessages.filter((m) => m.role === "user").length);

  const doSend = useCallback(async (text: string, baseMessages: ChatMsg[]) => {
    const txt = text.trim();
    if (!txt || loading) return;
    if (!hasKey) { setError(`Enter a ${activeModelObj.providerLabel} API key in Settings first.`); return; }
    setError("");
    setInput("");
    wa.clearAuto();
    if (taRef.current) { taRef.current.style.height = "auto"; }
    autoScrollRef.current = true;

    const userSeqNum = (rp?.nextSeqNum ?? allMessages.length);
    const userMsgId = await addMessage({
      rpId, seqNum: userSeqNum, role: "user", content: txt,
      timestamp: Date.now(), tokensEst: est(txt),
    });

    const aiSeqNum = userSeqNum + 1;
    await db.rps.update(rpId, {
      nextSeqNum: aiSeqNum + 1,
      totalTurns: (rp?.totalTurns || 0) + 1,
      lastActive: Date.now(),
      model,
      sysPrompt: localSysPrompt,
      lore: localLore,
      facts: localFacts,
      summary: localSummary,
      customInstructions: localInstructions,
    });

    setLoading(true);

    const rpData = {
      ...(rp || {}),
      model, sysPrompt: localSysPrompt, lore: localLore,
      facts: localFacts, summary: localSummary, customInstructions: localInstructions,
    } as RP;

    const msgs4Layer = [...baseMessages, { id: userMsgId, rpId, seqNum: userSeqNum, role: "user" as const, content: txt, timestamp: Date.now(), tokensEst: est(txt) }];
    const promptMessages = build4LayerPrompt(rpData, chars, msgs4Layer, txt, world);

    const thinkingEnabled = getThinkingEnabled(activeModelObj, rp?.generation || DEFAULT_GENERATION);
    const canStream = activeModelObj.supportsStreaming && (rp?.generation?.streamingEnabled ?? true);
    const payload = buildPayload(activeModelObj, {
      messages: promptMessages,
      maxTokens: Math.min(rp?.generation?.maxTokens ?? 2048, activeModelObj.maxOutputTokens),
      temperature: activeModelObj.supportsCustomSampling ? (rp?.generation?.temperature ?? 0.82) : undefined,
      topP: activeModelObj.supportsCustomSampling ? (rp?.generation?.topP ?? 1) : undefined,
      frequencyPenalty: activeModelObj.supportsCustomSampling ? (rp?.generation?.frequencyPenalty ?? 0) : undefined,
      presencePenalty: activeModelObj.supportsCustomSampling ? (rp?.generation?.presencePenalty ?? 0) : undefined,
      stream: canStream,
      thinkingEnabled,
    });

    let aiMsgDbId: number | null = null;

    try {
      abortRef.current?.abort();
      abortRef.current = new AbortController();
      const signal = abortRef.current.signal;

      let reply: string | null = null;

      if (canStream) {
        const res = await executeRequest(activeModelObj, activeKey, payload, signal);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setError(categorizeError(res.status, body, activeModelObj, "stream"));
          setLoading(false);
          return;
        }
        aiMsgDbId = await addMessage({ rpId, seqNum: aiSeqNum, role: "assistant", content: "", timestamp: Date.now(), tokensEst: 0 });
        setStreamingId(aiMsgDbId);
        let accumulated = "";
        reply = await streamResponse(res, {
          onToken: (_, full) => {
            accumulated = full;
            if (aiMsgDbId) db.chats.update(aiMsgDbId, { content: full, tokensEst: est(full) });
          },
        });
        reply = accumulated || reply;
        setStreamingId(null);
      } else {
        const res = await executeRequest(activeModelObj, activeKey, payload, signal);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setError(categorizeError(res.status, body, activeModelObj, "non-stream"));
          setLoading(false);
          return;
        }
        const data = await res.json();
        reply = extractContent(data);
        if (reply) {
          aiMsgDbId = await addMessage({ rpId, seqNum: aiSeqNum, role: "assistant", content: reply, timestamp: Date.now(), tokensEst: est(reply) });
        }
      }

      if (reply && similarity(reply, txt) > 0.9) {
        if (aiMsgDbId) await deleteMessage(aiMsgDbId);
        setError("⚠ Echo detected — response discarded");
      } else if (!reply) {
        if (aiMsgDbId) await db.chats.update(aiMsgDbId, { content: "(no response)" });
      }

      if (reply && (aiSeqNum + 1) % 20 === 0) {
        doSummarize(false);
      }

    } catch (e: unknown) {
      if (e instanceof Error && e.name === "AbortError") {
        if (aiMsgDbId) await db.chats.update(aiMsgDbId, { content: "(interrupted)" });
        showToast("⚠ Response interrupted");
      } else {
        setError("⚠ Network error: " + (e instanceof Error ? e.message : "unknown"));
      }
    } finally {
      abortRef.current = null;
      setStreamingId(null);
      setLoading(false);
    }
  }, [loading, hasKey, rp, rpId, model, chars, world, localSysPrompt, localLore, localFacts, localSummary, localInstructions, activeModelObj, activeKey, allMessages]);

  const doSummarize = useCallback(async (manual = false) => {
    if (summing || allMessages.length < 4) return;
    setSumming(true);
    try {
      const msgs = allMessages.slice(-30);
      const promptMsgs = buildSummarizationPrompt(msgs, localFacts, chars);
      const nimModel = getModel(model);
      const key = getProviderKey(nimModel, apiKeys);
      if (!key) return;
      const payload = buildPayload(nimModel, { messages: promptMsgs, maxTokens: 1200, stream: false, temperature: 0.25 });
      const res = await executeRequest(nimModel, key, payload);
      if (!res.ok) return;
      const data = await res.json();
      const raw = extractContent(data) ?? "";
      const { summary: newSummary, facts: newFacts } = parseSummarizationResponse(raw, localFacts);
      setLocalSummary(newSummary);
      setLocalFacts(newFacts);
      await db.rps.update(rpId, { summary: newSummary, facts: newFacts, memorySummary: newSummary });
      showToast(manual ? "✓ Memory updated" : "✓ Auto-memory updated");
    } catch { /* silent */ }
    finally { setSumming(false); }
  }, [summing, allMessages, localFacts, chars, model, apiKeys, rpId]);

  const handleRegen = async (msg: ChatMsg) => {
    if (loading) return;
    const idx = allMessages.findIndex((m) => m.id === msg.id);
    if (idx < 1) return;
    const prevUser = allMessages[idx - 1];
    if (!prevUser || prevUser.role !== "user") return;
    await deleteMessage(msg.id!);
    await doSend(prevUser.content, allMessages.slice(0, idx - 1));
  };

  const handleDelete = async (id: number) => {
    await deleteMessage(id);
  };

  const handleEditSave = async (msg: ChatMsg) => {
    if (!editText.trim()) return;
    const idx = allMessages.findIndex((m) => m.id === msg.id);
    if (idx < 0) return;
    for (let i = idx + 1; i < allMessages.length; i++) {
      if (allMessages[i].id) await deleteMessage(allMessages[i].id!);
    }
    await db.chats.update(msg.id!, { content: editText });
    setEditingId(null);
    if (msg.role === "user") {
      await doSend(editText, allMessages.slice(0, idx));
    }
  };

  const saveControls = async () => {
    await db.rps.update(rpId, {
      sysPrompt: localSysPrompt,
      lore: localLore,
      facts: localFacts,
      summary: localSummary,
      customInstructions: localInstructions,
      model,
      coreSysCache: "",
    });
    showToast("✓ RP saved");
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab" && wa.autoSuggest) { e.preventDefault(); wa.acceptAuto(); return; }
    if (e.key === "Escape") {
      if (wa.autoSuggest || wa.autoLoading) { e.preventDefault(); wa.clearAuto(); return; }
      if (wa.suggestion || wa.loading) { e.preventDefault(); wa.clear(); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      doSend(input, allMessages);
    }
  };

  const onTaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setInput(val);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
    wa.triggerAuto(val);
  };

  const handleScroll = () => {
    const el = msgsRef.current;
    if (!el) return;
    autoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  if (!rp) {
    return (
      <div className="nchat">
        <div className="nchat-topbar">
          <button className="back-btn" onClick={() => navigate("/rps")}>← RPs</button>
          <span className="nc-rp-name">Loading...</span>
        </div>
        <div className="empty-state" style={{ flex: 1 }}>
          <div className="spinner" style={{ width: 20, height: 20 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="nchat">
      <style>{S}</style>
      <div className="nchat-topbar">
        <button className="back-btn" onClick={() => { saveControls(); navigate("/rps"); }}>← RPs</button>
        <span className="nc-rp-name">{rp.name}</span>
        <span className="nc-stat">Turn {displayTurnCount}/{totalTurns}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <input
            className="jump-input"
            placeholder="#"
            value={jumpVal}
            onChange={(e) => setJumpVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const seq = Number(jumpVal);
                if (!isNaN(seq)) showToast(`Jump to #${seq} (load earlier to find)`);
                setJumpVal("");
              }
            }}
            title="Jump to turn #"
          />
        </div>
        <button className="wabtn" onClick={() => setShowSummary(true)} title="View summary">📖</button>
        <div className="nc-meter">
          <div className="nc-track"><div className="nc-fill" style={{ width: pct + "%", background: fillColor }} /></div>
          <span className="nc-pct" style={{ color: fillColor }}>{pct}%</span>
        </div>
        <select
          className="select"
          style={{ padding: "4px 6px", fontSize: 11, width: "auto", background: "#141414" }}
          value={model}
          onChange={(e) => {
            setModel(e.target.value);
            debounceRPSave({ model: e.target.value });
          }}
        >
          {MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className={`wabtn${controlsOpen ? " on" : ""}`} onClick={() => setControlsOpen((v) => !v)}>⚙ Controls</button>
      </div>

      {summing && (
        <div className="summing-bar">PROCESSING MEMORY… <span className="spinner" /></div>
      )}
      {error && <div className="err-bar">{error} <button style={{ marginLeft: 8, background: "transparent", border: "none", color: "#ff7070", cursor: "pointer", fontSize: 12 }} onClick={() => setError("")}>×</button></div>}

      <div className="nc-body">
        <div className={`nc-controls${controlsOpen ? "" : " off"}`}>
          <div className="nc-ctrl-hdr">CONTROLS</div>
          <div className="nc-ctrl-body">
            <div className="nc-ctrl-sec">
              <span className="nc-ctrl-label">SYSTEM PROMPT</span>
              <textarea className="nc-ctrl-ta" placeholder="Core rules for this RP..." value={localSysPrompt}
                onChange={(e) => { setLocalSysPrompt(e.target.value); debounceRPSave({ sysPrompt: e.target.value, coreSysCache: "" }); }} />
            </div>
            <div className="nc-ctrl-sec">
              <span className="nc-ctrl-label">LORE / WORLD</span>
              <textarea className="nc-ctrl-ta" placeholder="Setting, world details..." value={localLore}
                onChange={(e) => { setLocalLore(e.target.value); debounceRPSave({ lore: e.target.value, coreSysCache: "" }); }} />
            </div>
            <div className="nc-ctrl-sec">
              <span className="nc-ctrl-label">CANON FACTS</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {localFacts.map((f, i) => (
                  <div key={i} className="nc-fact-row">
                    <input className="nc-fact-inp" value={f} onChange={(e) => {
                      const next = localFacts.map((x, j) => j === i ? e.target.value : x);
                      setLocalFacts(next);
                      debounceRPSave({ facts: next });
                    }} />
                    <button className="btool danger" onClick={() => {
                      const next = localFacts.filter((_, j) => j !== i);
                      setLocalFacts(next);
                      debounceRPSave({ facts: next });
                    }}>×</button>
                  </div>
                ))}
                <button className="nc-fact-add" onClick={() => setLocalFacts((prev) => [...prev, ""])}>+ add fact</button>
              </div>
            </div>
            <div className="nc-ctrl-sec">
              <span className="nc-ctrl-label">STORY SUMMARY</span>
              <textarea className="nc-ctrl-ta" placeholder="Story so far..." value={localSummary}
                onChange={(e) => { setLocalSummary(e.target.value); debounceRPSave({ summary: e.target.value }); }} />
            </div>
            <div className="nc-ctrl-sec">
              <span className="nc-ctrl-label">INSTRUCTIONS</span>
              <textarea className="nc-ctrl-ta" placeholder="Writing style, format..." value={localInstructions}
                onChange={(e) => { setLocalInstructions(e.target.value); debounceRPSave({ customInstructions: e.target.value }); }} />
            </div>
            <div className="nc-ctrl-sec">
              <span className="nc-ctrl-label">MEMORY ACTIONS</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <button className="btn sm" disabled={summing || loading || allMessages.length < 4} onClick={() => doSummarize(true)}>⟳ Summarize now</button>
                <button className="btn sm" onClick={saveControls}>💾 Save controls</button>
                <button className="btn sm danger" onClick={() => navigate(`/rps/new?edit=${rpId}`)}>✏ Edit RP setup</button>
              </div>
            </div>
          </div>
        </div>

        <div className="nc-chat">
          <div className="nc-msgs" ref={msgsRef} onScroll={handleScroll}>
            {hasMore && (
              <div className="load-more">
                <button className="load-btn" disabled={loadingMore} onClick={loadEarlier}>
                  {loadingMore ? "Loading…" : "↑ Load 50 Earlier"}
                </button>
              </div>
            )}

            {allMessages.length === 0 && (
              <div className="empty-state" style={{ flex: 1, justifyContent: "center" }}>
                <div className="logo-hex" style={{ width: 36, height: 36 }} />
                <div className="empty-txt">START THE ROLEPLAY</div>
                <div style={{ fontSize: 11, color: "var(--text4)", fontFamily: "var(--mono)", textAlign: "center" }}>
                  Type your first action or dialogue below
                </div>
              </div>
            )}

            {allMessages.map((msg) => (
              <div key={msg.id} className={`bbl ${msg.role}`}>
                <div className="bmeta">
                  <span className="brole">
                    {msg.role === "user" ? "YOU" : msg.role === "assistant" ? "AI" : "SYS"}
                    {" "}{fmtTime(msg.timestamp)}
                  </span>
                  <div className="btools">
                    {msg.role === "assistant" && (
                      <button className="btool" onClick={() => handleRegen(msg)} disabled={loading}>🔄</button>
                    )}
                    <button className="btool" onClick={() => {
                      setEditingId(msg.id!);
                      setEditText(msg.content);
                    }}>✏</button>
                    <button className="btool" onClick={() => { navigator.clipboard.writeText(msg.content); showToast("✓ Copied"); }}>📋</button>
                    <button className="btool danger" onClick={() => handleDelete(msg.id!)}>🗑</button>
                  </div>
                </div>
                {editingId === msg.id ? (
                  <div className="editbox">
                    <textarea className="edit-ta" value={editText} onChange={(e) => setEditText(e.target.value)} />
                    <div className="edit-actions">
                      <button className="btn sm" onClick={() => setEditingId(null)}>Cancel</button>
                      <button className="btn sm primary" onClick={() => handleEditSave(msg)}>
                        {msg.role === "user" ? "Save & Resend" : "Save Edit"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={`bcontent${streamingId === msg.id ? " streaming" : ""}`}>
                    {msg.content || (streamingId === msg.id ? <span className="spinner" /> : "(empty)")}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {wa.suggestion && (
            <div className="wa-suggestion">
              <div className="wa-sug-hdr">
                <span className="wa-sug-label">
                  {wa.waMode?.toUpperCase()} {wa.loading && <span className="spinner" />}
                </span>
                <div className="wa-sug-actions">
                  <button className="wa-accept" onClick={wa.accept}>✓ Accept (Tab)</button>
                  <button className="wa-dismiss" onClick={wa.clear}>✕</button>
                </div>
              </div>
              <div className="wa-sug-body">{wa.suggestion}</div>
            </div>
          )}

          {wa.autoSuggest && (
            <div className="ghost-hint">
              <span className="ghost-txt">{wa.autoSuggest}</span>
              <button className="ghost-tab" onClick={wa.acceptAuto}>Tab ↹</button>
            </div>
          )}

          <div className="wa-bar">
            <button className={`wabtn${wa.waMode === "impersonate" ? " on" : ""}`}
              disabled={loading || wa.loading} onClick={() => wa.run("impersonate")}>
              {wa.loading && wa.waMode === "impersonate" ? <span className="spinner" /> : "🤖"} Impersonate
            </button>
            <button className={`wabtn${wa.waMode === "continue" ? " on" : ""}`}
              disabled={loading || wa.loading} onClick={() => wa.run("continue")}>
              {wa.loading && wa.waMode === "continue" ? <span className="spinner" /> : "→"} Continue
            </button>
            <button className={`wabtn${wa.waMode === "expand" ? " on" : ""}`}
              disabled={loading || wa.loading || !input.trim()} onClick={() => wa.run("expand")}>
              {wa.loading && wa.waMode === "expand" ? <span className="spinner" /> : "📝"} Expand
            </button>
            <button className={`wabtn${wa.autoEnabled ? " on" : ""}`}
              onClick={() => wa.setAutoEnabled(!wa.autoEnabled)}>
              AUTO <span className="wa-dot" style={{ color: wa.autoEnabled ? "#76b900" : "#333" }} />
              {wa.autoLoading && <span className="spinner" style={{ width: 5, height: 5, borderWidth: 1 }} />}
            </button>
            <div style={{ flex: 1 }} />
            {!hasKey && (
              <button className="wabtn" style={{ borderColor: "rgba(255,80,80,.3)", color: "#ff7070" }}
                onClick={() => navigate("/settings")}>⚠ Set API Key</button>
            )}
          </div>

          <div className="nc-iarea">
            <textarea
              ref={taRef}
              className="nc-ta"
              placeholder="Type your action or dialogue…  (Enter to send, Shift+Enter for new line)"
              value={input}
              onChange={onTaChange}
              onKeyDown={onKey}
              disabled={loading}
              rows={1}
            />
            {loading ? (
              <button className="sbtn stop" onClick={() => abortRef.current?.abort()}>■ Stop</button>
            ) : (
              <button className="sbtn" onClick={() => doSend(input, allMessages)} disabled={!input.trim() || loading}>SEND</button>
            )}
          </div>
        </div>
      </div>

      {showSummary && (
        <div className="summary-overlay" onClick={() => setShowSummary(false)}>
          <div className="summary-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-hdr">
              <span className="modal-title">STORY SUMMARY</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn sm" disabled={summing || loading} onClick={() => doSummarize(true)}>⟳ Regenerate</button>
                <button className="modal-close" onClick={() => setShowSummary(false)}>×</button>
              </div>
            </div>
            <div className="modal-body">
              {localSummary ? (
                <div style={{ fontSize: 13, color: "#ccc", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{localSummary}</div>
              ) : (
                <div style={{ fontSize: 12, color: "var(--text3)", fontFamily: "var(--mono)", padding: "20px 0", textAlign: "center" }}>
                  No summary yet. Click Regenerate to generate one.
                </div>
              )}
              {localFacts.filter(Boolean).length > 0 && (
                <div style={{ marginTop: 16, borderTop: "1px solid rgba(118,185,0,.08)", paddingTop: 14 }}>
                  <div className="section-label">CANON FACTS</div>
                  {localFacts.filter(Boolean).map((f, i) => (
                    <div key={i} style={{ fontSize: 12, color: "#888", padding: "3px 0", display: "flex", gap: 6 }}>
                      <span style={{ color: "#76b900" }}>—</span>{f}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setShowSummary(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
