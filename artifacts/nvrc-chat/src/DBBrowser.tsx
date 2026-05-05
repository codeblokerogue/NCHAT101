/**
 * DBBrowser.tsx — Forge Studio DB inspector
 * Uses new forge-studio schema (rps, chats, characters, worlds, templates, settings)
 */
import { useState, useEffect, useCallback } from "react";
import { db } from "./db";
import type { RP, ChatMsg, Character, World, Template, Setting } from "./db";

interface Props { onClose: () => void; }

type TableName = "rps" | "chats" | "characters" | "worlds" | "templates" | "settings";

const DB_STYLE = `
.dbb-overlay{position:fixed;inset:0;background:rgba(0,0,0,.82);backdrop-filter:blur(5px);z-index:300;display:flex;align-items:flex-start;justify-content:center;padding:20px;}
.dbb{background:#0f0f0f;border:1px solid rgba(118,185,0,.2);border-radius:10px;width:100%;max-width:960px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 80px rgba(0,0,0,.9);}
.dbb-hdr{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid rgba(118,185,0,.12);flex-shrink:0;}
.dbb-title{font-family:'Space Mono',monospace;font-size:12px;color:#76b900;letter-spacing:2px;}
.dbb-close{background:transparent;border:none;color:#555;font-size:18px;cursor:pointer;padding:2px 8px;border-radius:4px;}
.dbb-close:hover{color:#ff5050;}
.dbb-tabs{display:flex;border-bottom:1px solid rgba(118,185,0,.08);flex-shrink:0;}
.dbb-tab{flex:1;background:transparent;border:none;border-bottom:2px solid transparent;color:#444;font-family:'Space Mono',monospace;font-size:9px;letter-spacing:.8px;padding:8px 4px;cursor:pointer;transition:all .15s;}
.dbb-tab:hover{color:#76b900;}
.dbb-tab.on{border-bottom-color:#76b900;color:#76b900;background:rgba(118,185,0,.03);}
.dbb-body{flex:1;overflow-y:auto;padding:14px 16px;}
.dbb-body::-webkit-scrollbar{width:4px;}
.dbb-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.dbb-row{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:6px;padding:10px 12px;margin-bottom:8px;font-family:'Space Mono',monospace;font-size:10px;color:#888;word-break:break-all;line-height:1.6;}
.dbb-row-id{color:#76b900;margin-bottom:4px;}
.dbb-empty{padding:30px;text-align:center;font-family:'Space Mono',monospace;font-size:10px;color:#333;letter-spacing:1px;}
.dbb-count{font-family:'Space Mono',monospace;font-size:9px;color:#444;padding:6px 0 10px;letter-spacing:.5px;}
`;

const TABLES: TableName[] = ["rps", "chats", "characters", "worlds", "templates", "settings"];

export default function DBBrowser({ onClose }: Props) {
  const [tab, setTab] = useState<TableName>("rps");
  const [rows, setRows] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (t: TableName) => {
    setLoading(true);
    try {
      let data: unknown[] = [];
      switch (t) {
        case "rps": data = await db.rps.limit(100).toArray(); break;
        case "chats": data = await db.chats.limit(200).toArray(); break;
        case "characters": data = await db.characters.toArray(); break;
        case "worlds": data = await db.worlds.toArray(); break;
        case "templates": data = await db.templates.toArray(); break;
        case "settings": data = await db.settings.toArray(); break;
      }
      setRows(data);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(tab); }, [tab, load]);

  const renderRow = (row: unknown, i: number) => {
    const r = row as Record<string, unknown>;
    return (
      <div key={i} className="dbb-row">
        <div className="dbb-row-id">#{String(r.id ?? r.key ?? i)}</div>
        {Object.entries(r)
          .filter(([k]) => k !== "id" && k !== "key")
          .map(([k, v]) => (
            <div key={k}>
              <span style={{ color: "#555" }}>{k}:</span>{" "}
              <span style={{ color: "#999" }}>
                {typeof v === "string"
                  ? v.slice(0, 120) + (v.length > 120 ? "…" : "")
                  : typeof v === "object" && v !== null
                  ? JSON.stringify(v).slice(0, 100) + (JSON.stringify(v).length > 100 ? "…" : "")
                  : String(v)}
              </span>
            </div>
          ))}
      </div>
    );
  };

  return (
    <div className="dbb-overlay" onClick={onClose}>
      <style>{DB_STYLE}</style>
      <div className="dbb" onClick={(e) => e.stopPropagation()}>
        <div className="dbb-hdr">
          <span className="dbb-title">DB BROWSER — forge-studio</span>
          <button className="dbb-close" onClick={onClose}>×</button>
        </div>

        <div className="dbb-tabs">
          {TABLES.map((t) => (
            <button key={t} className={`dbb-tab${tab === t ? " on" : ""}`} onClick={() => setTab(t)}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="dbb-body">
          <div className="dbb-count">
            {loading ? "Loading…" : `${rows.length} record${rows.length !== 1 ? "s" : ""}`}
          </div>
          {!loading && rows.length === 0 && (
            <div className="dbb-empty">NO RECORDS IN {tab.toUpperCase()}</div>
          )}
          {!loading && rows.map(renderRow)}
        </div>
      </div>
    </div>
  );
}
