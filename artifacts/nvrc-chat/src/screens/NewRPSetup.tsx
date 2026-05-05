import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { db, DEFAULT_RP, DEFAULT_GENERATION, setSetting } from "../db";
import { useCharacters, useWorlds } from "../hooks/useDB";
import { MODELS, DEFAULT_MODEL } from "../lib/models";

const S = `
.setup-body{flex:1;overflow-y:auto;padding:20px;}
.setup-body::-webkit-scrollbar{width:4px;}
.setup-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.setup-inner{max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:18px;}
.multi-select{display:flex;flex-direction:column;gap:4px;background:#111;border:1px solid rgba(118,185,0,.12);border-radius:6px;max-height:140px;overflow-y:auto;}
.multi-select::-webkit-scrollbar{width:3px;}
.multi-select::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.multi-item{display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.03);cursor:pointer;transition:background .15s;}
.multi-item:last-child{border-bottom:none;}
.multi-item:hover{background:rgba(118,185,0,.04);}
.multi-item.selected{background:rgba(118,185,0,.07);}
.multi-check{width:14px;height:14px;border:1px solid rgba(118,185,0,.3);border-radius:3px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
.multi-check.on{background:rgba(118,185,0,.2);border-color:#76b900;}
.multi-item-name{font-size:12px;color:#ccc;}
.footer-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;}
`;

export default function NewRPSetup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get("edit") ? Number(params.get("edit")) : null;

  const chars = useCharacters() || [];
  const worlds = useWorlds() || [];

  const [name, setName] = useState("");
  const [sysPrompt, setSysPrompt] = useState("");
  const [lore, setLore] = useState("");
  const [customInstructions, setCustomInstructions] = useState("");
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [selectedCharIds, setSelectedCharIds] = useState<number[]>([]);
  const [selectedWorldId, setSelectedWorldId] = useState<number | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    db.rps.get(editId).then((rp) => {
      if (!rp) return;
      setName(rp.name);
      setSysPrompt(rp.sysPrompt);
      setLore(rp.lore);
      setCustomInstructions(rp.customInstructions);
      setModel(rp.model);
      setSelectedCharIds(rp.charIds);
      setSelectedWorldId(rp.worldId);
    });
  }, [editId]);

  const toggleChar = (id: number) =>
    setSelectedCharIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const saveRP = async (openChat: boolean) => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const now = Date.now();
      if (editId) {
        await db.rps.update(editId, {
          name: name.trim(), sysPrompt, lore, customInstructions,
          model, charIds: selectedCharIds, worldId: selectedWorldId,
          coreSysCache: "",
        });
        if (openChat) { await setSetting("lastRpId", editId); navigate(`/nchat/${editId}`); }
        else navigate(`/rps/${editId}`);
      } else {
        const rp = {
          ...DEFAULT_RP, name: name.trim(), created: now, lastActive: now,
          sysPrompt, lore, customInstructions, model,
          charIds: selectedCharIds, worldId: selectedWorldId,
          generation: { ...DEFAULT_GENERATION },
        };
        const id = await db.rps.add(rp);
        await setSetting("lastRpId", id);
        if (openChat) navigate(`/nchat/${id}`);
        else navigate(`/rps/${id}`);
      }
    } finally { setSaving(false); }
  };

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/rps")}>← RPs</button>
        <span className="topbar-title">{editId ? "EDIT RP" : "NEW ROLEPLAY"}</span>
      </div>

      <div className="setup-body rel">
        <div className="setup-inner">
          <div className="form-row">
            <label className="form-label">Name *</label>
            <input className="field" placeholder="Give your RP a name..." value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="form-row">
            <label className="form-label">Characters</label>
            {chars.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text3)", padding: "8px 0" }}>
                No characters yet — <span style={{ color: "var(--accent)", cursor: "pointer" }} onClick={() => navigate("/characters")}>create some first</span>
              </div>
            ) : (
              <div className="multi-select">
                {chars.map((c) => (
                  <div key={c.id} className={`multi-item${selectedCharIds.includes(c.id!) ? " selected" : ""}`} onClick={() => toggleChar(c.id!)}>
                    <div className={`multi-check${selectedCharIds.includes(c.id!) ? " on" : ""}`}>
                      {selectedCharIds.includes(c.id!) && <span style={{ color: "#76b900", fontSize: 10 }}>✓</span>}
                    </div>
                    <span className="multi-item-name">{c.name}</span>
                    {c.tags.length > 0 && <span style={{ marginLeft: "auto", fontSize: 10, color: "var(--text4)" }}>{c.tags.join(", ")}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-row">
            <label className="form-label">World</label>
            <select className="select" value={selectedWorldId ?? ""} onChange={(e) => setSelectedWorldId(e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">— None —</option>
              {worlds.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>

          <div className="form-row">
            <label className="form-label">System Prompt</label>
            <textarea className="field" style={{ minHeight: 90 }} placeholder="Core rules and tone for the AI..." value={sysPrompt} onChange={(e) => setSysPrompt(e.target.value)} />
          </div>

          <div className="form-row">
            <label className="form-label">Lore / World Notes</label>
            <textarea className="field" style={{ minHeight: 90 }} placeholder="Setting, history, world details..." value={lore} onChange={(e) => setLore(e.target.value)} />
          </div>

          <div className="form-row">
            <label className="form-label">Custom Instructions</label>
            <textarea className="field" style={{ minHeight: 70 }} placeholder="Writing style, POV, format preferences..." value={customInstructions} onChange={(e) => setCustomInstructions(e.target.value)} />
          </div>

          <div className="form-row">
            <label className="form-label">Model</label>
            <select className="select" value={model} onChange={(e) => setModel(e.target.value)}>
              {MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          <div className="footer-actions">
            <button className="btn" onClick={() => saveRP(false)} disabled={saving || !name.trim()}>
              {editId ? "Save Changes" : "Create & Save"}
            </button>
            <button className="btn primary" onClick={() => saveRP(true)} disabled={saving || !name.trim()}>
              {editId ? "Save & Open NCHAT" : "Create & Open NCHAT"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
