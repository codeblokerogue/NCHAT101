import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorlds } from "../hooks/useDB";
import { db } from "../db";

const S = `
.worlds-body{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}
.world-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:8px;padding:12px 14px;transition:border-color .15s;}
.world-card:hover{border-color:rgba(118,185,0,.14);}
.world-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;}
.world-name{font-family:'Space Mono',monospace;font-size:12px;color:#d0e8a0;}
.world-desc{font-size:12px;color:#666;line-height:1.5;margin-bottom:8px;}
.world-meta{font-family:'Space Mono',monospace;font-size:9px;color:#444;margin-bottom:8px;}
.world-actions{display:flex;gap:6px;}
.confirm-row{display:flex;gap:8px;align-items:center;font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;}
.search-bar{display:flex;gap:10px;padding:12px 20px;border-bottom:1px solid rgba(118,185,0,.08);flex-shrink:0;}
.search-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.12);color:#e0e0e0;padding:7px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.search-inp:focus{border-color:rgba(118,185,0,.35);}
.search-inp::placeholder{color:#2a2a2a;}
`;

export default function Worlds() {
  const navigate = useNavigate();
  const worlds = useWorlds() || [];
  const [search, setSearch] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3000); };

  const filtered = worlds.filter((w) => !search || w.name.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async (id: number) => {
    await db.worlds.delete(id);
    setConfirmId(null);
    showToast("✓ World deleted");
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">WORLD LIBRARY</span>
        <button className="btn primary" onClick={() => navigate("/worlds/new")}>+ CREATE</button>
      </div>

      <div className="search-bar rel">
        <input className="search-inp" placeholder="Search worlds..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--text4)", alignSelf: "center" }}>{filtered.length} worlds</span>
      </div>

      <div className="worlds-body rel">
        {filtered.length === 0 && (
          <div className="empty-state">
            <div className="logo-hex" />
            <div className="empty-txt">NO WORLDS YET</div>
            <button className="btn primary" onClick={() => navigate("/worlds/new")}>+ CREATE FIRST WORLD</button>
          </div>
        )}
        {filtered.map((w) => (
          <div key={w.id} className="world-card">
            {confirmId === w.id ? (
              <div className="confirm-row">
                <span>Delete "{w.name}"?</span>
                <button className="btn sm danger" onClick={() => handleDelete(w.id!)}>Yes</button>
                <button className="btn sm" onClick={() => setConfirmId(null)}>No</button>
              </div>
            ) : (
              <>
                <div className="world-top"><div className="world-name">{w.name}</div></div>
                {w.desc && <div className="world-desc">{w.desc.slice(0, 140)}{w.desc.length > 140 ? "…" : ""}</div>}
                <div className="world-meta">
                  {w.factions.length > 0 && `${w.factions.length} factions · `}
                  {w.locations.length > 0 && `${w.locations.length} locations`}
                </div>
                <div className="world-actions">
                  <button className="btn sm" onClick={() => navigate(`/worlds/${w.id}`)}>✏ Edit</button>
                  <button className="btn sm danger" onClick={() => setConfirmId(w.id!)}>🗑 Delete</button>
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
