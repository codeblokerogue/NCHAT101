/**
 * DBBrowser.tsx
 * Full IndexedDB browser — reads/edits/deletes from Dexie directly.
 * Opened via "🗄 DB" button in the header.
 * Self-contained — no App state dependencies except onClose().
 */
import { useState, useEffect, useCallback, Fragment } from "react";
import { db } from "./db";
import type { Chat, ArchivedMessage } from "./db";

interface Props {
  onClose: () => void;
}

const CHAT_TEXT_FIELDS = [
  { key: "name",               label: "Name" },
  { key: "model",              label: "Model" },
  { key: "lore",               label: "Lore",                multiline: true },
  { key: "summary",            label: "Summary",             multiline: true },
  { key: "facts",              label: "Facts",               multiline: true },
  { key: "sysPrompt",          label: "System Prompt",       multiline: true },
  { key: "customInstructions", label: "Custom Instructions", multiline: true },
];

const DB_STYLE = `
.dbb-overlay{position:fixed;inset:0;background:rgba(0,0,0,.82);backdrop-filter:blur(5px);z-index:300;display:flex;align-items:flex-start;justify-content:center;padding:20px;}
.dbb{background:#0f0f0f;border:1px solid rgba(118,185,0,.2);border-radius:10px;width:100%;max-width:1040px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 80px rgba(0,0,0,.9);}
.dbb-hdr{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid rgba(118,185,0,.12);flex-shrink:0;}
.dbb-title{font-family:'Space Mono',monospace;font-size:12px;color:#76b900;letter-spacing:2px;}
.dbb-hdr-right{display:flex;gap:8px;align-items:center;}
.dbb-tabs{display:flex;gap:0;border-bottom:1px solid rgba(118,185,0,.1);flex-shrink:0;}
.dbb-tab{background:transparent;border:none;border-bottom:2px solid transparent;color:#555;font-family:'Space Mono',monospace;font-size:10px;letter-spacing:1px;padding:9px 18px;cursor:pointer;transition:all .15s;}
.dbb-tab:hover{color:#888;}
.dbb-tab.on{color:#76b900;border-bottom-color:#76b900;}
.dbb-body{flex:1;overflow-y:auto;padding:16px 18px;min-height:0;}
.dbb-body::-webkit-scrollbar{width:4px;}
.dbb-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.12);border-radius:4px;}
.dbt{width:100%;border-collapse:collapse;font-size:12px;}
.dbt th{font-family:'Space Mono',monospace;font-size:9px;color:#555;letter-spacing:1px;text-align:left;padding:6px 10px;border-bottom:1px solid rgba(118,185,0,.08);white-space:nowrap;}
.dbt td{padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.03);color:#bbb;vertical-align:top;}
.dbt tr:hover td{background:rgba(118,185,0,.03);}
.dbt tr.expanded td{background:rgba(118,185,0,.04);}
.dbt-id{font-family:'Space Mono',monospace;font-size:9px;color:#444;max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.dbt-name{font-weight:500;color:#d0e8a0;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.dbt-model{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.dbt-date{font-family:'Space Mono',monospace;font-size:9px;color:#444;}
.dbt-num{font-family:'Space Mono',monospace;font-size:10px;color:#666;}
.row-expand{background:transparent;border:1px solid rgba(118,185,0,.15);color:#76b900;font-family:'Space Mono',monospace;font-size:9px;padding:2px 8px;border-radius:4px;cursor:pointer;transition:all .15s;}
.row-expand:hover{background:rgba(118,185,0,.08);}
.row-expand.on{background:rgba(118,185,0,.1);border-color:#76b900;}
.row-del{background:transparent;border:1px solid rgba(255,80,80,.15);color:#774444;font-family:'Space Mono',monospace;font-size:9px;padding:2px 8px;border-radius:4px;cursor:pointer;transition:all .15s;margin-left:6px;}
.row-del:hover{border-color:#ff5050;color:#ff5050;}
.edit-panel{background:#0a0a0a;border:1px solid rgba(118,185,0,.1);border-radius:6px;padding:14px;margin:6px 0 10px;}
.edit-panel-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.ep-field{display:flex;flex-direction:column;gap:4px;}
.ep-field.full{grid-column:1/-1;}
.ep-label{font-family:'Space Mono',monospace;font-size:9px;color:#555;letter-spacing:1px;}
.ep-inp{background:#111;border:1px solid rgba(118,185,0,.1);color:#ccc;padding:6px 9px;border-radius:5px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;width:100%;}
.ep-inp:focus{border-color:rgba(118,185,0,.35);}
.ep-ta{background:#111;border:1px solid rgba(118,185,0,.1);color:#ccc;padding:6px 9px;border-radius:5px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;width:100%;resize:vertical;min-height:70px;line-height:1.5;}
.ep-ta:focus{border-color:rgba(118,185,0,.35);}
.ep-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:10px;grid-column:1/-1;}
.ep-save{background:#76b900;border:none;color:#0a0a0a;padding:5px 14px;border-radius:5px;font-family:'Space Mono',monospace;font-size:10px;cursor:pointer;letter-spacing:.5px;transition:all .15s;}
.ep-save:hover{background:#8fd400;}
.ep-cancel{background:transparent;border:1px solid rgba(255,255,255,.1);color:#666;padding:5px 12px;border-radius:5px;font-family:'Space Mono',monospace;font-size:10px;cursor:pointer;transition:all .15s;}
.ep-cancel:hover{border-color:#888;color:#aaa;}
.gen-json{background:#0a0a0a;border:1px solid rgba(255,255,255,.05);border-radius:5px;padding:10px;font-family:'Space Mono',monospace;font-size:10px;color:#666;white-space:pre-wrap;max-height:120px;overflow-y:auto;}
.msg-toolbar{display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap;}
.msg-select{background:#111;border:1px solid rgba(118,185,0,.15);color:#ccc;padding:6px 10px;border-radius:5px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;flex:1;min-width:180px;}
.msg-select:focus{border-color:rgba(118,185,0,.4);}
.msg-count{font-family:'Space Mono',monospace;font-size:9px;color:#444;white-space:nowrap;}
.msg-list{display:flex;flex-direction:column;gap:6px;}
.msg-row{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:6px;padding:9px 12px;display:flex;gap:10px;align-items:flex-start;}
.msg-row.user{border-left:2px solid rgba(118,185,0,.3);}
.msg-row.ai{border-left:2px solid rgba(120,120,255,.2);}
.msg-row.system{border-left:2px solid rgba(240,184,0,.25);}
.msg-meta{display:flex;flex-direction:column;gap:3px;flex-shrink:0;min-width:68px;}
.msg-role{font-family:'Space Mono',monospace;font-size:9px;letter-spacing:1px;}
.msg-row.user .msg-role{color:#76b900;}
.msg-row.ai .msg-role{color:#8888ff;}
.msg-row.system .msg-role{color:#f0b800;}
.msg-seq{font-family:'Space Mono',monospace;font-size:8px;color:#333;}
.msg-body{flex:1;font-size:12px;color:#aaa;line-height:1.5;white-space:pre-wrap;word-break:break-word;max-height:120px;overflow-y:auto;}
.msg-del{background:transparent;border:none;color:#333;cursor:pointer;font-size:12px;padding:2px 5px;border-radius:3px;transition:all .15s;flex-shrink:0;align-self:flex-start;}
.msg-del:hover{color:#ff5050;background:rgba(255,80,80,.08);}
.msg-load-more{display:flex;justify-content:center;padding:10px 0;}
.msg-load-btn{background:transparent;border:1px solid rgba(118,185,0,.18);color:#76b900;font-family:'Space Mono',monospace;font-size:9px;padding:5px 16px;border-radius:20px;cursor:pointer;transition:all .15s;letter-spacing:1px;}
.msg-load-btn:hover{background:rgba(118,185,0,.07);}
.msg-load-btn:disabled{opacity:.4;cursor:not-allowed;}
.msg-empty{font-family:'Space Mono',monospace;font-size:10px;color:#333;text-align:center;padding:40px 0;}
.io-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
.io-btn{background:transparent;border:1px solid rgba(118,185,0,.18);color:#76b900;font-family:'Space Mono',monospace;font-size:10px;padding:5px 14px;border-radius:5px;cursor:pointer;letter-spacing:.5px;transition:all .15s;}
.io-btn:hover{background:rgba(118,185,0,.07);}
.io-btn.imp{border-color:rgba(100,180,255,.2);color:#6ab0ff;}
.io-btn.imp:hover{background:rgba(100,180,255,.05);}
.dbb-loading{font-family:'Space Mono',monospace;font-size:10px;color:#444;text-align:center;padding:40px 0;}
.dbb-err{font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;padding:10px 0;}
.badge{font-family:'Space Mono',monospace;font-size:9px;background:rgba(118,185,0,.1);color:#76b900;padding:1px 6px;border-radius:3px;margin-left:6px;}
`;

const fmtDate = (ts?: number) => {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-US", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
};

export default function DBBrowser({ onClose }: Props) {
  const [tab,       setTab]       = useState<"chats" | "messages">("chats");
  const [chats,     setChats]     = useState<Chat[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [err,       setErr]       = useState("");

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editDraft,  setEditDraft]  = useState<Record<string, Record<string, string>>>({});
  const [saving,     setSaving]     = useState<string | null>(null);

  const [msgChatId,  setMsgChatId]  = useState("");
  const [msgRows,    setMsgRows]    = useState<ArchivedMessage[]>([]);
  const [msgBefore,  setMsgBefore]  = useState<number | null>(null);
  const [msgHasMore, setMsgHasMore] = useState(false);
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgTotal,   setMsgTotal]   = useState(0);

  const PAGE = 40;

  const refreshChats = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const all = await db.chats.orderBy("updatedAt").reverse().toArray();
      setChats(all);
    } catch (e: any) {
      setErr("DB read error: " + e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshChats(); }, [refreshChats]);

  const getDraft = (chatId: string) => editDraft[chatId] || {};

  const setDraftField = (chatId: string, field: string, value: string) => {
    setEditDraft(prev => ({ ...prev, [chatId]: { ...(prev[chatId] || {}), [field]: value } }));
  };

  const saveChatEdits = async (chat: Chat) => {
    const draft = editDraft[chat.id] || {};
    if (!Object.keys(draft).length) { setExpandedId(null); return; }
    setSaving(chat.id);
    try {
      const updated = { ...chat, ...draft, updatedAt: Date.now() };
      await db.chats.put(updated);
      setChats(prev => prev.map(c => c.id === chat.id ? updated : c));
      setEditDraft(prev => { const n = { ...prev }; delete n[chat.id]; return n; });
      setExpandedId(null);
    } catch (e: any) {
      setErr("Save failed: " + e.message);
    } finally {
      setSaving(null);
    }
  };

  const deleteChat = async (id: string) => {
    if (!window.confirm("Delete this chat and all its archived messages?")) return;
    try {
      await db.transaction("rw", db.chats, db.messages, async () => {
        await db.chats.delete(id);
        await db.messages.where("chatId").equals(id).delete();
      });
      setChats(prev => prev.filter(c => c.id !== id));
      if (expandedId === id) setExpandedId(null);
    } catch (e: any) {
      setErr("Delete failed: " + e.message);
    }
  };

  const loadMsgs = useCallback(async (chatId: string, beforeSeq: number | null) => {
    if (!chatId) return;
    setMsgLoading(true);
    try {
      const total = await db.messages.where("chatId").equals(chatId).count();
      setMsgTotal(total);

      let rows: ArchivedMessage[];
      if (beforeSeq === null) {
        rows = await db.messages
          .where("[chatId+seqNum]")
          .between([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER])
          .reverse()
          .limit(PAGE)
          .toArray();
        rows.reverse();
      } else {
        rows = await db.messages
          .where("[chatId+seqNum]")
          .between([chatId, 0], [chatId, beforeSeq], true, false)
          .reverse()
          .limit(PAGE)
          .toArray();
        rows.reverse();
      }

      const oldest = rows.length ? rows[0].seqNum : 0;
      const olderCount = await db.messages
        .where("[chatId+seqNum]")
        .between([chatId, 0], [chatId, oldest], true, false)
        .count();

      if (beforeSeq === null) {
        setMsgRows(rows);
      } else {
        setMsgRows(prev => [...rows, ...prev]);
      }
      setMsgBefore(oldest);
      setMsgHasMore(olderCount > 0);
    } catch (e: any) {
      setErr("Failed to load messages: " + e.message);
    } finally {
      setMsgLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "messages" && msgChatId) {
      setMsgRows([]);
      setMsgBefore(null);
      setMsgHasMore(false);
      loadMsgs(msgChatId, null);
    }
  }, [tab, msgChatId, loadMsgs]);

  const deleteMsg = async (chatId: string, seqNum: number) => {
    try {
      await db.messages.where("[chatId+seqNum]").equals([chatId, seqNum]).delete();
      setMsgRows(prev => prev.filter(r => !(r.chatId === chatId && r.seqNum === seqNum)));
      setMsgTotal(t => t - 1);
    } catch (e: any) {
      setErr("Delete failed: " + e.message);
    }
  };

  const exportAll = async () => {
    try {
      const allChats = await db.chats.toArray();
      const allMsgs  = await db.messages.toArray();
      const blob = new Blob([JSON.stringify({ chats: allChats, messages: allMsgs }, null, 2)], { type: "application/json" });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = "nchat-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setErr("Export failed: " + e.message);
    }
  };

  const importAll = () => {
    const input = document.createElement("input");
    input.type   = "file";
    input.accept = ".json,application/json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data.chats) { setErr("Invalid backup file — no 'chats' field found."); return; }
        if (!window.confirm(`Import ${data.chats.length} chats and ${data.messages?.length || 0} messages? Existing records with the same ID will be overwritten.`)) return;
        await db.transaction("rw", db.chats, db.messages, async () => {
          await db.chats.bulkPut(data.chats);
          if (data.messages?.length) await db.messages.bulkPut(data.messages);
        });
        await refreshChats();
        setErr("");
        alert("Import successful.");
      } catch (e: any) {
        setErr("Import failed: " + e.message);
      }
    };
    input.click();
  };

  return (
    <>
      <style>{DB_STYLE}</style>
      <div className="dbb-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="dbb">
          <div className="dbb-hdr">
            <span className="dbb-title">🗄 DB BROWSER — IndexedDB · nchat</span>
            <div className="dbb-hdr-right">
              <div className="io-bar">
                <button className="io-btn" onClick={exportAll}>⬇ EXPORT JSON</button>
                <button className="io-btn imp" onClick={importAll}>⬆ IMPORT JSON</button>
              </div>
              <button className="row-expand" onClick={onClose}>✕ CLOSE</button>
            </div>
          </div>

          <div className="dbb-tabs">
            <button className={"dbb-tab" + (tab === "chats" ? " on" : "")} onClick={() => setTab("chats")}>
              CHATS <span className="badge">{chats.length}</span>
            </button>
            <button className={"dbb-tab" + (tab === "messages" ? " on" : "")} onClick={() => setTab("messages")}>
              MESSAGE ARCHIVE
            </button>
          </div>

          <div className="dbb-body">
            {err && <div className="dbb-err">⚠ {err}</div>}

            {tab === "chats" && (
              loading ? <div className="dbb-loading">LOADING…</div> : (
                <table className="dbt">
                  <thead>
                    <tr>
                      <th>NAME</th><th>MODEL</th><th>MSGS</th><th>UPDATED</th><th>ID</th><th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {chats.map(chat => {
                      const isExp = expandedId === chat.id;
                      const draft = getDraft(chat.id);
                      return (
                        <Fragment key={chat.id}>
                          <tr className={isExp ? "expanded" : ""}>
                            <td className="dbt-name">{chat.name || "—"}</td>
                            <td className="dbt-model">{chat.model?.split("/").pop() || "—"}</td>
                            <td className="dbt-num">{chat.messages?.length ?? 0}w / {chat.nextSeqNum ?? 0}t</td>
                            <td className="dbt-date">{fmtDate(chat.updatedAt)}</td>
                            <td className="dbt-id" title={chat.id}>{chat.id?.slice(0, 8)}…</td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <button
                                className={"row-expand" + (isExp ? " on" : "")}
                                onClick={() => {
                                  setExpandedId(isExp ? null : chat.id);
                                  if (!isExp) setEditDraft(prev => ({ ...prev, [chat.id]: {} }));
                                }}
                              >
                                {isExp ? "▲ CLOSE" : "▼ OPEN"}
                              </button>
                              <button className="row-del" onClick={() => deleteChat(chat.id)}>✕</button>
                            </td>
                          </tr>
                          {isExp && (
                            <tr>
                              <td colSpan={6} style={{ padding: 0 }}>
                                <div className="edit-panel">
                                  <div className="edit-panel-grid">
                                    {CHAT_TEXT_FIELDS.map(f => (
                                      <div key={f.key} className={"ep-field" + (f.multiline ? " full" : "")}>
                                        <span className="ep-label">{f.label}</span>
                                        {f.multiline ? (
                                          <textarea
                                            className="ep-ta"
                                            rows={4}
                                            value={draft[f.key] !== undefined ? draft[f.key] : ((chat as any)[f.key] || "")}
                                            onChange={e => setDraftField(chat.id, f.key, e.target.value)}
                                          />
                                        ) : (
                                          <input
                                            className="ep-inp"
                                            type="text"
                                            value={draft[f.key] !== undefined ? draft[f.key] : ((chat as any)[f.key] || "")}
                                            onChange={e => setDraftField(chat.id, f.key, e.target.value)}
                                          />
                                        )}
                                      </div>
                                    ))}
                                    <div className="ep-field full">
                                      <span className="ep-label">GENERATION (read-only — edit via ⚙ PARAMETERS)</span>
                                      <div className="gen-json">{JSON.stringify(chat.generation || {}, null, 2)}</div>
                                    </div>
                                    <div className="ep-field full">
                                      <span className="ep-label">CHARACTERS ({chat.chars?.length || 0})</span>
                                      <div className="gen-json">
                                        {(chat.chars || []).map(c => c.name ? `▸ ${c.name}: ${c.desc?.slice(0, 80) || "(no description)"}` : null).filter(Boolean).join("\n") || "(no characters)"}
                                      </div>
                                    </div>
                                    <div className="ep-actions">
                                      <button className="ep-cancel" onClick={() => { setExpandedId(null); setEditDraft(prev => { const n = { ...prev }; delete n[chat.id]; return n; }); }}>Cancel</button>
                                      <button className="ep-save" disabled={saving === chat.id} onClick={() => saveChatEdits(chat)}>
                                        {saving === chat.id ? "Saving…" : "✓ Save"}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              )
            )}

            {tab === "messages" && (
              <>
                <div className="msg-toolbar">
                  <select
                    className="msg-select"
                    value={msgChatId}
                    onChange={e => { setMsgChatId(e.target.value); setMsgRows([]); setMsgBefore(null); setMsgHasMore(false); }}
                  >
                    <option value="">— Select a chat —</option>
                    {chats.map(c => (
                      <option key={c.id} value={c.id}>{c.name || c.id.slice(0, 12)}</option>
                    ))}
                  </select>
                  {msgChatId && (
                    <span className="msg-count">{msgTotal} messages total · {msgRows.length} loaded</span>
                  )}
                </div>
                {!msgChatId && <div className="msg-empty">Select a chat to browse its archived message history.</div>}
                {msgChatId && msgLoading && !msgRows.length && <div className="dbb-loading">LOADING…</div>}
                {msgChatId && (
                  <>
                    {msgHasMore && (
                      <div className="msg-load-more">
                        <button className="msg-load-btn" disabled={msgLoading} onClick={() => loadMsgs(msgChatId, msgBefore)}>
                          {msgLoading ? "LOADING…" : "↑ LOAD OLDER MESSAGES"}
                        </button>
                      </div>
                    )}
                    <div className="msg-list">
                      {msgRows.length === 0 && !msgLoading && (
                        <div className="msg-empty">No archived messages found for this chat.</div>
                      )}
                      {msgRows.map(row => (
                        <div key={row.chatId + "-" + row.seqNum} className={"msg-row " + (row.role === "user" ? "user" : row.role === "system" ? "system" : "ai")}>
                          <div className="msg-meta">
                            <span className="msg-role">{row.role === "user" ? "YOU" : row.role === "system" ? "SYS" : "AI"}</span>
                            <span className="msg-seq">#{row.seqNum}</span>
                          </div>
                          <div className="msg-body">{row.content}</div>
                          <button className="msg-del" title="Delete message" onClick={() => deleteMsg(row.chatId, row.seqNum)}>✕</button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
