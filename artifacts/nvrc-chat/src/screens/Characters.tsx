import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCharacters } from "../hooks/useDB";
import { db } from "../db";

const S = `
.chars-body{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}
.chars-body::-webkit-scrollbar{width:4px;}
.chars-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.char-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:8px;padding:12px 14px;transition:border-color .15s;}
.char-card:hover{border-color:rgba(118,185,0,.14);}
.char-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;}
.char-name{font-family:'Space Mono',monospace;font-size:12px;color:#d0e8a0;}
.char-desc{font-size:12px;color:#666;line-height:1.5;margin-bottom:8px;}
.char-tags{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;}
.char-actions{display:flex;gap:6px;}
.confirm-row{display:flex;gap:8px;align-items:center;font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;}
.search-bar{display:flex;gap:10px;padding:12px 20px;border-bottom:1px solid rgba(118,185,0,.08);flex-shrink:0;}
.search-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.12);color:#e0e0e0;padding:7px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.search-inp:focus{border-color:rgba(118,185,0,.35);}
.search-inp::placeholder{color:#2a2a2a;}
`;

export default function Characters() {
  const navigate = useNavigate();
  const chars = useCharacters() || [];
  const [search, setSearch] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3000); };

  const filtered = chars.filter((c) =>
    !search ||
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.tags.some((t) => t.toLowerCase().includes(search.toLowerCase()))
  );

  const handleDelete = async (id: number) => {
    await db.characters.delete(id);
    setConfirmId(null);
    showToast("✓ Character deleted");
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">CHARACTER LIBRARY</span>
        <button className="btn primary" onClick={() => navigate("/characters/new")}>+ CREATE</button>
      </div>

      <div className="search-bar rel">
        <input className="search-inp" placeholder="Search by name or tag..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--text4)", alignSelf: "center" }}>{filtered.length} chars</span>
      </div>

      <div className="chars-body rel">
        {filtered.length === 0 && (
          <div className="empty-state">
            <div className="logo-hex" />
            <div className="empty-txt">NO CHARACTERS YET</div>
            <button className="btn primary" onClick={() => navigate("/characters/new")}>+ CREATE FIRST CHARACTER</button>
          </div>
        )}
        {filtered.map((c) => (
          <div key={c.id} className="char-card">
            {confirmId === c.id ? (
              <div className="confirm-row">
                <span>Delete "{c.name}"?</span>
                <button className="btn sm danger" onClick={() => handleDelete(c.id!)}>Yes</button>
                <button className="btn sm" onClick={() => setConfirmId(null)}>No</button>
              </div>
            ) : (
              <>
                <div className="char-top">
                  <div className="char-name">{c.name}</div>
                </div>
                {c.desc && <div className="char-desc">{c.desc.slice(0, 120)}{c.desc.length > 120 ? "…" : ""}</div>}
                {c.tags.length > 0 && (
                  <div className="char-tags">{c.tags.map((t, i) => <span key={i} className="tag">{t}</span>)}</div>
                )}
                <div className="char-actions">
                  <button className="btn sm" onClick={() => navigate(`/characters/${c.id}`)}>✏ Edit</button>
                  <button className="btn sm danger" onClick={() => setConfirmId(c.id!)}>🗑 Delete</button>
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
