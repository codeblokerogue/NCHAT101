import { useNavigate } from "react-router-dom";
import { useArchivedRPs } from "../hooks/useDB";
import { db, deleteRP } from "../db";
import { fmtDate } from "../lib/utils";
import { useState } from "react";
import { exportJson } from "../lib/utils";

const S = `
.arch-body{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}
.arch-body::-webkit-scrollbar{width:4px;}
.arch-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.arch-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:8px;padding:12px 14px;transition:border-color .15s;opacity:.85;}
.arch-card:hover{border-color:rgba(118,185,0,.14);opacity:1;}
.arch-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;}
.arch-name{font-family:'Space Mono',monospace;font-size:12px;color:#888;}
.arch-meta{font-family:'Space Mono',monospace;font-size:9px;color:#3a3a3a;margin-bottom:8px;}
.arch-actions{display:flex;gap:6px;}
.confirm-row{display:flex;gap:8px;align-items:center;font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;}
`;

export default function Archive() {
  const navigate = useNavigate();
  const archivedRPs = useArchivedRPs() || [];
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2500); };

  const handleRestore = async (id: number) => {
    await db.rps.update(id, { status: "active", lastActive: Date.now() });
    showToast("✓ RP restored");
  };

  const handleExport = async (id: number) => {
    const rp = await db.rps.get(id);
    if (!rp) return;
    const msgs = await db.chats.where("rpId").equals(id).toArray();
    exportJson({ rp, messages: msgs }, `${rp.name.replace(/\s+/g, "_")}_export.json`);
    showToast("✓ Exported");
  };

  const handleDelete = async (id: number) => {
    await deleteRP(id);
    setConfirmId(null);
    showToast("✓ Permanently deleted");
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">ARCHIVE</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--text4)" }}>
          {archivedRPs.length} archived
        </span>
      </div>

      <div className="arch-body rel">
        {archivedRPs.length === 0 && (
          <div className="empty-state">
            <div className="logo-hex" />
            <div className="empty-txt">NO ARCHIVED RPS</div>
            <div style={{ fontSize: 11, color: "var(--text4)", fontFamily: "var(--mono)", textAlign: "center" }}>
              Archive RPs from the RPs list or RP detail screen
            </div>
          </div>
        )}
        {archivedRPs.map((rp) => (
          <div key={rp.id} className="arch-card">
            {confirmId === rp.id ? (
              <div className="confirm-row">
                <span>Permanently delete "{rp.name}" and all messages?</span>
                <button className="btn sm danger" onClick={() => handleDelete(rp.id!)}>Yes, delete forever</button>
                <button className="btn sm" onClick={() => setConfirmId(null)}>Cancel</button>
              </div>
            ) : (
              <>
                <div className="arch-top"><div className="arch-name">{rp.name}</div></div>
                <div className="arch-meta">Archived · {fmtDate(rp.lastActive)} · {rp.totalTurns} turns</div>
                <div className="arch-actions">
                  <button className="btn sm" onClick={() => handleRestore(rp.id!)}>↩ Restore</button>
                  <button className="btn sm" onClick={() => handleExport(rp.id!)}>↗ Export JSON</button>
                  <button className="btn sm danger" onClick={() => setConfirmId(rp.id!)}>🗑 Delete Forever</button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
