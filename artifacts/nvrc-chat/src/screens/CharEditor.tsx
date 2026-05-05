import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { db } from "../db";

const S = `
.editor-body{flex:1;overflow-y:auto;padding:20px;}
.editor-inner{max-width:600px;margin:0 auto;display:flex;flex-direction:column;gap:16px;}
.tag-input-row{display:flex;gap:8px;}
.tag-input{flex:1;background:#111;border:1px solid rgba(118,185,0,.12);color:#e0e0e0;padding:7px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.tag-input:focus{border-color:rgba(118,185,0,.35);}
.tag-input::placeholder{color:#2a2a2a;}
.tags-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;}
.tag-item{display:inline-flex;align-items:center;gap:4px;background:rgba(118,185,0,.08);border:1px solid rgba(118,185,0,.15);color:#a0c860;padding:3px 8px;border-radius:12px;font-family:'Space Mono',monospace;font-size:9px;}
.tag-rm{background:transparent;border:none;color:#555;cursor:pointer;font-size:11px;line-height:1;padding:0 2px;}
.tag-rm:hover{color:#ff5050;}
`;

export default function CharEditor() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2000); };

  useEffect(() => {
    if (isNew) return;
    db.characters.get(Number(id)).then((c) => {
      if (!c) return;
      setName(c.name);
      setDesc(c.desc);
      setTags(c.tags);
    });
  }, [id, isNew]);

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) setTags((prev) => [...prev, t]);
    setTagInput("");
  };

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (isNew) {
        await db.characters.add({ name: name.trim(), desc, tags });
        showToast("✓ Character created");
      } else {
        await db.characters.update(Number(id), { name: name.trim(), desc, tags });
        showToast("✓ Saved");
      }
      setTimeout(() => navigate("/characters"), 800);
    } finally { setSaving(false); }
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/characters")}>← Characters</button>
        <span className="topbar-title">{isNew ? "CREATE CHARACTER" : "EDIT CHARACTER"}</span>
        <button className="btn primary" onClick={save} disabled={saving || !name.trim()}>Save</button>
        {!isNew && (
          <button className="btn danger" onClick={async () => { await db.characters.delete(Number(id)); navigate("/characters"); }}>Delete</button>
        )}
      </div>

      <div className="editor-body rel">
        <div className="editor-inner">
          <div className="form-row">
            <label className="form-label">Name *</label>
            <input className="field" placeholder="Character name..." value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="form-row">
            <label className="form-label">Description</label>
            <textarea className="field" style={{ minHeight: 120 }} placeholder="Who are they? Personality, appearance, backstory, speech patterns..." value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>

          <div className="form-row">
            <label className="form-label">Tags</label>
            <div className="tag-input-row">
              <input
                className="tag-input"
                placeholder="Add tag (Enter to add)..."
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }}
              />
              <button className="btn sm" onClick={addTag}>Add</button>
            </div>
            {tags.length > 0 && (
              <div className="tags-row">
                {tags.map((t, i) => (
                  <span key={i} className="tag-item">
                    {t}
                    <button className="tag-rm" onClick={() => setTags((prev) => prev.filter((_, j) => j !== i))}>×</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
