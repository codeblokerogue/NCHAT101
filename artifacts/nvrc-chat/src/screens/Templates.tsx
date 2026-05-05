import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTemplates } from "../hooks/useDB";
import { db } from "../db";
import type { Template } from "../db";

const S = `
.tmpl-body{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}
.tmpl-body::-webkit-scrollbar{width:4px;}
.tmpl-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.tmpl-card{background:#111;border:1px solid rgba(255,255,255,.04);border-radius:8px;padding:12px 14px;transition:border-color .15s;}
.tmpl-card:hover{border-color:rgba(118,185,0,.14);}
.tmpl-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;}
.tmpl-name{font-family:'Space Mono',monospace;font-size:12px;color:#d0e8a0;}
.tmpl-type{font-family:'Space Mono',monospace;font-size:9px;color:#444;background:rgba(118,185,0,.06);border:1px solid rgba(118,185,0,.1);padding:2px 7px;border-radius:10px;}
.tmpl-preview{font-size:11px;color:#666;line-height:1.5;margin-bottom:8px;font-family:'DM Sans',sans-serif;}
.tmpl-actions{display:flex;gap:6px;}
.tmpl-modal-ta{width:100%;background:#0d0d0d;border:1px solid rgba(118,185,0,.12);color:#ccc;padding:10px 12px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;resize:vertical;outline:none;line-height:1.6;min-height:140px;}
.tmpl-modal-ta:focus{border-color:rgba(118,185,0,.3);}
.confirm-row{display:flex;gap:8px;align-items:center;font-family:'Space Mono',monospace;font-size:10px;color:#ff7070;}
`;

type TabType = "rp" | "character" | "prompt";

function TemplateModal({ onClose, onSave, type }: { onClose: () => void; onSave: (t: Omit<Template, "id">) => void; type: TabType }) {
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  return (
    <div className="overlay">
      <div className="modal">
        <div className="modal-hdr">
          <span className="modal-title">NEW {type.toUpperCase()} TEMPLATE</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className="form-row">
            <label className="form-label">Template Name</label>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Template name..." />
          </div>
          <div className="form-row">
            <label className="form-label">Content</label>
            <textarea className="tmpl-modal-ta" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Template content..." />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!name.trim()} onClick={() => onSave({ type, name: name.trim(), data: { content } })}>Create</button>
        </div>
      </div>
    </div>
  );
}

export default function Templates() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabType>("rp");
  const templates = useTemplates(tab) || [];
  const [showCreate, setShowCreate] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2500); };

  const handleSave = async (t: Omit<Template, "id">) => {
    await db.templates.add(t);
    setShowCreate(false);
    showToast("✓ Template created");
  };

  const handleDelete = async (id: number) => {
    await db.templates.delete(id);
    setConfirmId(null);
    showToast("✓ Deleted");
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">TEMPLATES</span>
        <button className="btn primary" onClick={() => setShowCreate(true)}>+ CREATE</button>
      </div>

      <div className="tabs rel">
        {(["rp", "character", "prompt"] as TabType[]).map((t) => (
          <button key={t} className={`tab${tab === t ? " on" : ""}`} onClick={() => setTab(t)}>
            {t === "rp" ? "RP TEMPLATES" : t === "character" ? "CHARACTER TEMPLATES" : "PROMPT PRESETS"}
          </button>
        ))}
      </div>

      <div className="tmpl-body rel">
        {templates.length === 0 && (
          <div className="empty-state">
            <div className="logo-hex" />
            <div className="empty-txt">NO {tab.toUpperCase()} TEMPLATES YET</div>
            <button className="btn primary" onClick={() => setShowCreate(true)}>+ CREATE TEMPLATE</button>
          </div>
        )}
        {templates.map((t) => (
          <div key={t.id} className="tmpl-card">
            {confirmId === t.id ? (
              <div className="confirm-row">
                <span>Delete "{t.name}"?</span>
                <button className="btn sm danger" onClick={() => handleDelete(t.id!)}>Yes</button>
                <button className="btn sm" onClick={() => setConfirmId(null)}>No</button>
              </div>
            ) : (
              <>
                <div className="tmpl-top">
                  <div className="tmpl-name">{t.name}</div>
                  <span className="tmpl-type">{t.type}</span>
                </div>
                {t.data.content && (
                  <div className="tmpl-preview">{String(t.data.content).slice(0, 120)}{String(t.data.content).length > 120 ? "…" : ""}</div>
                )}
                <div className="tmpl-actions">
                  <button className="btn sm danger" onClick={() => setConfirmId(t.id!)}>🗑 Delete</button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {showCreate && <TemplateModal type={tab} onClose={() => setShowCreate(false)} onSave={handleSave} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
