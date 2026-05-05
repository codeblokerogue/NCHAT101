import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db, getApiKeys, setSetting } from "../db";
import { MODELS, DEFAULT_MODEL, WA_MODEL_ID } from "../lib/models";
import { executeRequest, buildPayload } from "../lib/api";
import { getModel } from "../lib/models";

const S = `
.settings-body{flex:1;overflow-y:auto;padding:20px;}
.settings-body::-webkit-scrollbar{width:4px;}
.settings-body::-webkit-scrollbar-thumb{background:rgba(118,185,0,.1);border-radius:2px;}
.settings-inner{max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:0;}
.s-section{padding:18px 0;border-bottom:1px solid rgba(118,185,0,.06);}
.s-section:last-child{border-bottom:none;}
.s-section-title{font-family:'Space Mono',monospace;font-size:9px;color:#76b900;letter-spacing:1.5px;margin-bottom:14px;}
.s-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.02);}
.s-row:last-child{border-bottom:none;}
.s-row-col{display:flex;flex-direction:column;gap:6px;padding:8px 0;}
.s-label{font-size:12px;color:#888;}
.s-sub{font-family:'Space Mono',monospace;font-size:9px;color:#3a3a3a;margin-top:2px;}
.key-row{display:flex;gap:8px;align-items:center;}
.key-inp{flex:1;background:#111;border:1px solid rgba(118,185,0,.12);color:#ccc;padding:7px 10px;border-radius:6px;font-size:12px;font-family:'DM Sans',sans-serif;outline:none;}
.key-inp:focus{border-color:rgba(118,185,0,.35);}
.key-inp::placeholder{color:#2a2a2a;}
.key-status{font-family:'Space Mono',monospace;font-size:9px;padding:2px 7px;border-radius:10px;}
.key-status.ok{color:#76b900;background:rgba(118,185,0,.08);border:1px solid rgba(118,185,0,.2);}
.key-status.miss{color:#ff7070;background:rgba(255,80,80,.06);border:1px solid rgba(255,80,80,.15);}
.key-status.testing{color:#f0b800;background:rgba(240,184,0,.06);border:1px solid rgba(240,184,0,.15);}
.range-val{font-family:'Space Mono',monospace;font-size:10px;color:#76b900;min-width:36px;text-align:right;}
.range{width:100%;accent-color:#76b900;margin-top:6px;}
`;

export default function Settings() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"general" | "models" | "wa" | "backup">("general");
  const [keys, setKeys] = useState({ nvidia: "", deepseek: "", moonshot: "" });
  const [defaultModel, setDefaultModel] = useState(DEFAULT_MODEL);
  const [waModel, setWaModel] = useState(WA_MODEL_ID);
  const [waAutoDelay, setWaAutoDelay] = useState(500);
  const [waAutoMin, setWaAutoMin] = useState(12);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2500); };

  useEffect(() => {
    getApiKeys().then(setKeys);
    db.settings.get("defaultModel").then((r) => r && setDefaultModel(r.value as string));
    db.settings.get("waModel").then((r) => r && setWaModel(r.value as string));
    db.settings.get("waAutoDelay").then((r) => r && setWaAutoDelay(r.value as number));
    db.settings.get("waAutoMin").then((r) => r && setWaAutoMin(r.value as number));
  }, []);

  const saveKey = async (provider: string, val: string) => {
    await setSetting(`apikey:${provider}`, val);
    showToast("✓ Key saved");
  };

  const testKey = async (provider: string, key: string) => {
    if (!key.trim()) return;
    setTestingKey(provider);
    setTestResult((prev) => ({ ...prev, [provider]: "testing" }));
    try {
      const modelId = provider === "moonshot" ? "kimi-k2.5" : provider === "deepseek" ? "deepseek-ai/deepseek-v3.2" : DEFAULT_MODEL;
      const m = getModel(modelId);
      const payload = buildPayload(m, { messages: [{ role: "user", content: "Hi" }], maxTokens: 5, stream: false });
      const res = await executeRequest(m, key, payload);
      setTestResult((prev) => ({ ...prev, [provider]: res.ok ? "ok" : `error ${res.status}` }));
    } catch { setTestResult((prev) => ({ ...prev, [provider]: "network error" })); }
    finally { setTestingKey(null); }
  };

  const KeyRow = ({ provider, label, placeholder }: { provider: keyof typeof keys; label: string; placeholder: string }) => (
    <div className="s-row-col">
      <div className="s-label">{label}</div>
      <div className="key-row">
        <input
          className="key-inp" type="password" placeholder={placeholder}
          value={keys[provider]} onChange={(e) => setKeys((p) => ({ ...p, [provider]: e.target.value }))}
          onBlur={() => saveKey(provider, keys[provider])}
        />
        <button className="btn sm" disabled={!keys[provider] || testingKey === provider}
          onClick={() => testKey(provider, keys[provider])}>
          {testingKey === provider ? "…" : "Test"}
        </button>
        {testResult[provider] && (
          <span className={`key-status ${testResult[provider] === "ok" ? "ok" : testResult[provider] === "testing" ? "testing" : "miss"}`}>
            {testResult[provider] === "ok" ? "✓ OK" : testResult[provider] === "testing" ? "…" : "✗ fail"}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="screen">
      <style>{S}</style>
      <div className="grid-bg" />
      <div className="topbar rel">
        <button className="back-btn" onClick={() => navigate("/")}>← Home</button>
        <span className="topbar-title">SETTINGS</span>
      </div>

      <div className="tabs rel">
        {(["general", "models", "wa", "backup"] as const).map((t) => (
          <button key={t} className={`tab${tab === t ? " on" : ""}`} onClick={() => setTab(t)}>
            {t === "general" ? "GENERAL" : t === "models" ? "MODEL / API KEYS" : t === "wa" ? "WA CONFIG" : "BACKUP"}
          </button>
        ))}
      </div>

      <div className="settings-body rel">
        <div className="settings-inner">
          {tab === "general" && (
            <div className="s-section">
              <div className="s-section-title">GENERAL</div>
              <div className="s-row">
                <div>
                  <div className="s-label">Default Model</div>
                  <div className="s-sub">Used when creating new RPs</div>
                </div>
                <select className="select" style={{ width: "auto", minWidth: 200 }} value={defaultModel}
                  onChange={async (e) => { setDefaultModel(e.target.value); await setSetting("defaultModel", e.target.value); }}>
                  {MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            </div>
          )}

          {tab === "models" && (
            <div className="s-section">
              <div className="s-section-title">API KEYS</div>
              <KeyRow provider="nvidia" label="NVIDIA API Key" placeholder="nvapi-..." />
              <KeyRow provider="deepseek" label="DeepSeek API Key" placeholder="sk-..." />
              <KeyRow provider="moonshot" label="Moonshot (Kimi) API Key" placeholder="sk-..." />
            </div>
          )}

          {tab === "wa" && (
            <div className="s-section">
              <div className="s-section-title">WRITING ASSIST</div>
              <div className="s-row-col">
                <div className="s-label">WA Model</div>
                <div className="s-sub">Model used for writing assist suggestions</div>
                <select className="select" style={{ marginTop: 6 }} value={waModel}
                  onChange={async (e) => { setWaModel(e.target.value); await setSetting("waModel", e.target.value); }}>
                  {MODELS.filter((m) => m.provider === "nvidia").map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div className="s-row-col" style={{ marginTop: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <div className="s-label">Auto-suggestion delay</div>
                  <span className="range-val">{waAutoDelay}ms</span>
                </div>
                <input type="range" className="range" min={200} max={2000} step={100} value={waAutoDelay}
                  onChange={(e) => setWaAutoDelay(Number(e.target.value))}
                  onMouseUp={async () => await setSetting("waAutoDelay", waAutoDelay)} />
              </div>
              <div className="s-row-col">
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <div className="s-label">Minimum chars for auto-suggest</div>
                  <span className="range-val">{waAutoMin}</span>
                </div>
                <input type="range" className="range" min={3} max={50} value={waAutoMin}
                  onChange={(e) => setWaAutoMin(Number(e.target.value))}
                  onMouseUp={async () => await setSetting("waAutoMin", waAutoMin)} />
              </div>
            </div>
          )}

          {tab === "backup" && (
            <div className="s-section">
              <div className="s-section-title">BACKUP & EXPORT</div>
              <div style={{ fontSize: 12, color: "var(--text3)", lineHeight: 1.7, marginBottom: 12 }}>
                Export and import options are available in the Tools screen.
              </div>
              <button className="btn" onClick={() => navigate("/tools")}>→ Open Tools</button>
            </div>
          )}
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
