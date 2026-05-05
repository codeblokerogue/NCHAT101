import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "../db";
import { exportJson, readJsonFile } from "../lib/utils";

const S = `
.tools-body{flex:1;overflow-y:auto;padding:20px;}
.tools-inner{max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:14px;}
.tool-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:8px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;}
.tool-card-top{display:flex;align-items:center;gap:10px;}
.tool-icon{font-size:20px;width:32px;text-align:center;}
.tool-info{flex:1;}
.tool-title{font-family:'Space Mono',monospace;font-size:11px;color:#d0e8a0;letter-spacing:.5px;margin-bottom:3px;}
.tool-desc{font-size:12px;color:#555;line-height:1.5;}
.diag-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:4px;}
.diag-block{background:#0d0d0d;border:1px solid rgba(118,185,0,.08);border-radius:6px;padding:8px 10px;}
.diag-label{font-family:'Space Mono',monospace;font-size:8px;color:#444;letter-spacing:1px;margin-bottom:4px;}
.diag-val{font-family:'Space Mono',monospace;font-size:14px;color:#76b900;}
`;

export default function Tools() {
  const navigate = useNavigate();
  const importRef = useRef<HTMLInputElement>(null);
  const [diagData, setDiagData] = useState<{ rps: number; chars: number; worlds: number; msgs: number; templates: number } | null>(null);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3000); };

  const runDiag = async () => {
    const [rps, chars, worlds, msgs, templates] = await Promise.all([
      db.rps.count(), db.characters.count(), db.worlds.count(), db.chats.count(), db.templates.count(),
    ]);
    setDiagData({ rps, chars, worlds, msgs, templates });
  };

  const exportAll = async () => {
    const [rps, chars, worlds, msgs, settings, templates] = await Promise.all([
      db.rps.toArray(), db.characters.toArray(), db.worlds.toArray(),
      db.chats.toArray(), db.settings.toArray(), db.templates.toArray(),
    ]);
    exportJson({ version: 1, exported: Date.now(), rps, characters: chars, worlds, messages: msgs, settings, templates },
      `forge-studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
    showToast("✓ Backup exported");
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const data = await readJsonFile(file) as { version: number; rps?: unknown[]; characters?: unknown[]; worlds?: unknown[]; messages?: unknown[]; templates?: unknown[] };
      if (!data?.version) throw new Error("Invalid backup file");
      await db.transaction("rw", [db.rps, db.characters, db.worlds, db.chats, db.templates], async () => {
        if (data.rps) await db.rps.bulkPut(data.rps as any);
        if (data.characters) await db.characters.bulkPut(data.characters as any);
        if (data.worlds) await db.worlds.bulkPut(data.worlds as any);
        if (data.messages) await db.chats.bulkPut(data.messages as any);
        if (data.templates) await db.templates.bulkPut(data.templates as any);
      });
      showToast("✓ Import complete");
    } catch (err: unknown) {
      showToast(`⚠ Import failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">TOOLS</span>
      </div>

      <div className="tools-body rel">
        <div className="tools-inner">
          <div className="tool-card">
            <div className="tool-card-top">
              <span className="tool-icon">📤</span>
              <div className="tool-info">
                <div className="tool-title">EXPORT ALL DATA</div>
                <div className="tool-desc">Download a complete JSON backup of all RPs, characters, worlds, messages, templates, and settings.</div>
              </div>
            </div>
            <button className="btn" onClick={exportAll}>Export Backup</button>
          </div>

          <div className="tool-card">
            <div className="tool-card-top">
              <span className="tool-icon">📥</span>
              <div className="tool-info">
                <div className="tool-title">IMPORT JSON BACKUP</div>
                <div className="tool-desc">Restore from a previously exported Forge Studio backup file. Existing data will be merged (not overwritten).</div>
              </div>
            </div>
            <input ref={importRef} type="file" accept=".json" style={{ display: "none" }} onChange={handleImport} />
            <button className="btn" disabled={importing} onClick={() => importRef.current?.click()}>
              {importing ? "Importing…" : "Select Backup File"}
            </button>
          </div>

          <div className="tool-card">
            <div className="tool-card-top">
              <span className="tool-icon">🔍</span>
              <div className="tool-info">
                <div className="tool-title">DIAGNOSTICS</div>
                <div className="tool-desc">View database stats and storage usage.</div>
              </div>
            </div>
            <button className="btn" onClick={runDiag}>Run Diagnostics</button>
            {diagData && (
              <div className="diag-grid">
                <div className="diag-block">
                  <div className="diag-label">ACTIVE RPs</div>
                  <div className="diag-val">{diagData.rps}</div>
                </div>
                <div className="diag-block">
                  <div className="diag-label">MESSAGES</div>
                  <div className="diag-val">{diagData.msgs.toLocaleString()}</div>
                </div>
                <div className="diag-block">
                  <div className="diag-label">CHARACTERS</div>
                  <div className="diag-val">{diagData.chars}</div>
                </div>
                <div className="diag-block">
                  <div className="diag-label">WORLDS</div>
                  <div className="diag-val">{diagData.worlds}</div>
                </div>
              </div>
            )}
          </div>

          <div className="tool-card">
            <div className="tool-card-top">
              <span className="tool-icon">🗄</span>
              <div className="tool-info">
                <div className="tool-title">DATABASE BROWSER</div>
                <div className="tool-desc">Inspect raw database contents for debugging.</div>
              </div>
            </div>
            <div style={{ fontSize: 12, color: "var(--text3)", fontFamily: "var(--mono)" }}>
              DB: forge-studio · IndexedDB · 6 tables
            </div>
          </div>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
