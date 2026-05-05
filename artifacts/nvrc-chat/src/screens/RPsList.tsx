import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useRPs } from "../hooks/useDB";
import { db, duplicateRP, deleteRP, setSetting } from "../db";
import { fmtTime } from "../lib/utils";
import Toast from "./Toast";

const S = `
.rps-body{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}
.rps-body::-webkit-scrollbar{width:4px;}
.rps-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.rp-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:8px;padding:13px 16px;transition:border-color .15s;}
.rp-card:hover{border-color:rgba(118,185,0,.14);}
.rp-card-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:6px;}
.rp-name{font-family:'Space Mono',monospace;font-size:12px;color:#d0e8a0;letter-spacing:.5px;}
.rp-meta{font-family:'Space Mono',monospace;font-size:9px;color:#444;letter-spacing:.5px;margin-bottom:10px;}
.rp-actions{display:flex;gap:6px;flex-wrap:wrap;}
.search-bar{display:flex;gap:10px;padding:12px 20px;border-bottom:1px solid rgba(118,185,0,.08);flex-shrink:0;}
.search-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.12);color:#e0e0e0;padding:7px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.search-inp:focus{border-color:rgba(118,185,0,.35);}
.search-inp::placeholder{color:#2a2a2a;}
.confirm-row{display:flex;gap:8px;align-items:center;padding:8px 0;font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;}
`;

export default function RPsList() {
  const navigate = useNavigate();
  const rps = useRPs() || [];
  const [search, setSearch] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3000); };

  const filtered = rps.filter((r) =>
    !search || r.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpen = async (id: number) => {
    await setSetting("lastRpId", id);
    await db.rps.update(id, { lastActive: Date.now() });
    navigate(`/nchat/${id}`);
  };

  const handleDuplicate = async (id: number) => {
    await duplicateRP(id);
    showToast("✓ RP duplicated");
  };

  const handleArchive = async (id: number) => {
    await db.rps.update(id, { status: "archived" });
    showToast("✓ RP archived");
  };

  const handleDelete = async (id: number) => {
    await deleteRP(id);
    setConfirmId(null);
    showToast("✓ RP deleted");
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">ROLEPLAY SESSIONS</span>
        <button className="btn primary" onClick={() => navigate("/rps/new")}>+ NEW RP</button>
      </div>

      <div className="search-bar rel">
        <input
          className="search-inp"
          placeholder="Search RPs..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--text4)", alignSelf: "center" }}>
          {filtered.length} RP{filtered.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="rps-body rel">
        {filtered.length === 0 && (
          <div className="empty-state">
            <div className="logo-hex" />
            <div className="empty-txt">NO ROLEPLAY SESSIONS YET</div>
            <button className="btn primary" onClick={() => navigate("/rps/new")}>+ CREATE YOUR FIRST RP</button>
          </div>
        )}
        {filtered.map((rp) => (
          <div key={rp.id} className="rp-card">
            {confirmId === rp.id ? (
              <div className="confirm-row">
                <span>Delete "{rp.name}"?</span>
                <button className="btn sm danger" onClick={() => handleDelete(rp.id!)}>Yes, delete</button>
                <button className="btn sm" onClick={() => setConfirmId(null)}>Cancel</button>
              </div>
            ) : (
              <>
                <div className="rp-card-top">
                  <div className="rp-name">{rp.name}</div>
                </div>
                <div className="rp-meta">
                  Last active: {fmtTime(rp.lastActive)} · {rp.totalTurns} turns · {rp.model.split("/").pop()}
                </div>
                <div className="rp-actions">
                  <button className="btn sm primary" onClick={() => handleOpen(rp.id!)}>Open NCHAT</button>
                  <button className="btn sm" onClick={() => navigate(`/rps/${rp.id}`)}>Details</button>
                  <button className="btn sm" onClick={() => handleDuplicate(rp.id!)}>Duplicate</button>
                  <button className="btn sm" onClick={() => handleArchive(rp.id!)}>Archive</button>
                  <button className="btn sm danger" onClick={() => setConfirmId(rp.id!)}>Delete</button>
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
