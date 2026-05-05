import { useNavigate, useParams } from "react-router-dom";
import { useRP, useCharactersByIds, useWorld } from "../hooks/useDB";
import { db, deleteRP, duplicateRP, setSetting } from "../db";
import { fmtDate, fmtTime } from "../lib/utils";
import { useState } from "react";

const S = `
.rpd-body{flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:16px;}
.rpd-body::-webkit-scrollbar{width:4px;}
.rpd-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.rpd-meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}
.meta-block{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:7px;padding:10px 12px;}
.meta-label{font-family:'Space Mono',monospace;font-size:8px;color:#555;letter-spacing:1px;margin-bottom:4px;}
.meta-val{font-family:'Space Mono',monospace;font-size:12px;color:#a0c860;}
.preview-block{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:7px;padding:12px 14px;}
.preview-head{font-family:'Space Mono',monospace;font-size:9px;color:rgba(118,185,0,.6);letter-spacing:1px;margin-bottom:8px;}
.preview-text{font-size:12px;color:#888;line-height:1.6;white-space:pre-wrap;word-break:break-word;}
.danger-zone{border:1px solid rgba(255,80,80,.15);border-radius:7px;padding:12px 14px;display:flex;gap:8px;align-items:center;}
.confirm-del{display:flex;gap:8px;align-items:center;font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;}
.chars-list{display:flex;gap:6px;flex-wrap:wrap;}
.char-pill{background:rgba(118,185,0,.08);border:1px solid rgba(118,185,0,.15);color:#a0c860;padding:3px 10px;border-radius:12px;font-family:'Space Mono',monospace;font-size:10px;}
.preview-turns{display:flex;flex-direction:column;gap:8px;}
.turn-row{padding:8px 10px;border-radius:6px;font-size:12px;line-height:1.55;color:#aaa;}
.turn-row.user{background:rgba(118,185,0,.05);border:1px solid rgba(118,185,0,.1);color:#d8f0a0;align-self:flex-end;max-width:80%;}
.turn-row.ai{background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.05);color:#ccc;align-self:flex-start;max-width:80%;}
`;

export default function RPDetail() {
  const { id } = useParams<{ id: string }>();
  const rpId = Number(id);
  const navigate = useNavigate();
  const rp = useRP(rpId);
  const chars = useCharactersByIds(rp?.charIds || []);
  const world = useWorld(rp?.worldId);
  const [confirmDel, setConfirmDel] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3000); };

  if (!rp) return (
    <div className="screen">
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/rps")}>← RPs</button>
        <span className="topbar-title">RP NOT FOUND</span>
      </div>
      <div className="empty-state rel"><div className="empty-txt">RP NOT FOUND</div></div>
    </div>
  );

  const handleOpen = async () => {
    await setSetting("lastRpId", rpId);
    await db.rps.update(rpId, { lastActive: Date.now() });
    navigate(`/nchat/${rpId}`);
  };

  const handleArchive = async () => {
    await db.rps.update(rpId, { status: "archived" });
    navigate("/rps");
  };

  const handleDuplicate = async () => {
    const newId = await duplicateRP(rpId);
    showToast("✓ Duplicated");
    navigate(`/rps/${newId}`);
  };

  const handleDelete = async () => {
    await deleteRP(rpId);
    navigate("/rps");
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/rps")}>← RPs</button>
        <span className="topbar-title">{rp.name}</span>
        <button className="btn primary" onClick={handleOpen}>Open in NCHAT ▶</button>
      </div>

      <div className="rpd-body rel">
        <div className="rpd-meta">
          <div className="meta-block">
            <div className="meta-label">CREATED</div>
            <div className="meta-val">{fmtDate(rp.created)}</div>
          </div>
          <div className="meta-block">
            <div className="meta-label">LAST ACTIVE</div>
            <div className="meta-val">{fmtTime(rp.lastActive)}</div>
          </div>
          <div className="meta-block">
            <div className="meta-label">TURNS / MODEL</div>
            <div className="meta-val">{rp.totalTurns} · {rp.model.split("/").pop()}</div>
          </div>
        </div>

        {chars.length > 0 && (
          <div className="preview-block">
            <div className="preview-head">CHARACTERS</div>
            <div className="chars-list">
              {chars.map((c) => <span key={c.id} className="char-pill">{c.name}</span>)}
            </div>
          </div>
        )}

        {world && (
          <div className="preview-block">
            <div className="preview-head">WORLD</div>
            <div className="preview-text" style={{ color: "#76b900" }}>{world.name}</div>
            {world.desc && <div className="preview-text" style={{ marginTop: 6 }}>{world.desc.slice(0, 200)}{world.desc.length > 200 ? "…" : ""}</div>}
          </div>
        )}

        {rp.sysPrompt && (
          <div className="preview-block">
            <div className="preview-head">SYSTEM PROMPT</div>
            <div className="preview-text">{rp.sysPrompt.slice(0, 400)}{rp.sysPrompt.length > 400 ? "…" : ""}</div>
          </div>
        )}

        {rp.lore && (
          <div className="preview-block">
            <div className="preview-head">LORE / WORLD NOTES</div>
            <div className="preview-text">{rp.lore.slice(0, 400)}{rp.lore.length > 400 ? "…" : ""}</div>
          </div>
        )}

        {rp.summary && (
          <div className="preview-block">
            <div className="preview-head">STORY SUMMARY</div>
            <div className="preview-text">{rp.summary.slice(0, 400)}{rp.summary.length > 400 ? "…" : ""}</div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => navigate(`/rps/new?edit=${rpId}`)}>✏ Edit Setup</button>
          <button className="btn" onClick={handleDuplicate}>Duplicate</button>
          <button className="btn" onClick={handleArchive}>Archive</button>
        </div>

        <div className="danger-zone">
          {confirmDel ? (
            <div className="confirm-del">
              <span>Permanently delete "{rp.name}" and all its messages?</span>
              <button className="btn sm danger" onClick={handleDelete}>Yes, delete</button>
              <button className="btn sm" onClick={() => setConfirmDel(false)}>Cancel</button>
            </div>
          ) : (
            <button className="btn danger" onClick={() => setConfirmDel(true)}>🗑 Delete RP</button>
          )}
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
