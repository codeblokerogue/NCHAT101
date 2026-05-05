import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { db } from "../db";

const S = `
.editor-body{flex:1;overflow-y:auto;padding:20px;}
.editor-inner{max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:16px;}
.list-editor{display:flex;flex-direction:column;gap:6px;}
.list-item-row{display:flex;gap:6px;align-items:center;}
.list-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.1);color:#ccc;padding:6px 8px;border-radius:5px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.list-inp:focus{border-color:rgba(118,185,0,.3);}
.list-add{background:transparent;border:1px dashed rgba(118,185,0,.2);color:#555;font-family:'Space Mono',monospace;font-size:9px;padding:6px;border-radius:5px;cursor:pointer;width:100%;margin-top:4px;transition:all .2s;}
.list-add:hover{border-color:#76b900;color:#76b900;}
.rm-btn{background:transparent;border:none;color:#333;cursor:pointer;font-size:12px;padding:2px 5px;border-radius:4px;}
.rm-btn:hover{color:#ff5050;}
`;

export default function WorldEditor() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [rules, setRules] = useState("");
  const [factions, setFactions] = useState<string[]>([""]);
  const [locations, setLocations] = useState<string[]>([""]);
  const [timeline, setTimeline] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2000); };

  useEffect(() => {
    if (isNew) return;
    db.worlds.get(Number(id)).then((w) => {
      if (!w) return;
      setName(w.name); setDesc(w.desc); setRules(w.rules);
      setFactions(w.factions.length ? w.factions : [""]);
      setLocations(w.locations.length ? w.locations : [""]);
      setTimeline(w.timeline);
    });
  }, [id, isNew]);

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    const data = {
      name: name.trim(), desc, rules,
      factions: factions.filter(Boolean),
      locations: locations.filter(Boolean),
      timeline,
    };
    try {
      if (isNew) await db.worlds.add(data);
      else await db.worlds.update(Number(id), data);
      showToast("✓ Saved");
      setTimeout(() => navigate("/worlds"), 800);
    } finally { setSaving(false); }
  };

  const updateList = (list: string[], setList: (v: string[]) => void, idx: number, val: string) => {
    setList(list.map((x, i) => i === idx ? val : x));
  };

  const removeFromList = (list: string[], setList: (v: string[]) => void, idx: number) => {
    if (list.length <= 1) setList([""]);
    else setList(list.filter((_, i) => i !== idx));
  };

  const ListEditor = ({ label, list, setList }: { label: string; list: string[]; setList: (v: string[]) => void }) => (
    <div className="form-row">
      <label className="form-label">{label}</label>
      <div className="list-editor">
        {list.map((item, idx) => (
          <div key={idx} className="list-item-row">
            <input className="list-inp" value={item} placeholder={`${label} ${idx + 1}...`}
              onChange={(e) => updateList(list, setList, idx, e.target.value)} />
            <button className="rm-btn" onClick={() => removeFromList(list, setList, idx)}>×</button>
          </div>
        ))}
        <button className="list-add" onClick={() => setList([...list, ""])}>+ Add {label.toLowerCase()}</button>
      </div>
    </div>
  );

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/worlds")}>← Worlds</button>
        <span className="topbar-title">{isNew ? "CREATE WORLD" : "EDIT WORLD"}</span>
        <button className="btn primary" onClick={save} disabled={saving || !name.trim()}>Save</button>
        {!isNew && (
          <button className="btn danger" onClick={async () => { await db.worlds.delete(Number(id)); navigate("/worlds"); }}>Delete</button>
        )}
      </div>

      <div className="editor-body rel">
        <div className="editor-inner">
          <div className="form-row">
            <label className="form-label">World Name *</label>
            <input className="field" placeholder="Name your world..." value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-row">
            <label className="form-label">Description</label>
            <textarea className="field" style={{ minHeight: 80 }} placeholder="Overview, atmosphere, genre..." value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
          <div className="form-row">
            <label className="form-label">Rules</label>
            <textarea className="field" style={{ minHeight: 70 }} placeholder="Physics, magic system, social rules..." value={rules} onChange={(e) => setRules(e.target.value)} />
          </div>
          <ListEditor label="Factions" list={factions} setList={setFactions} />
          <ListEditor label="Locations" list={locations} setList={setLocations} />
          <div className="form-row">
            <label className="form-label">Timeline</label>
            <textarea className="field" style={{ minHeight: 80 }} placeholder="Key events, history, current era..." value={timeline} onChange={(e) => setTimeline(e.target.value)} />
          </div>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
