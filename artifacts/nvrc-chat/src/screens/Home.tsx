import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getLastRpId, db } from "../db";
import { useRPCount } from "../hooks/useDB";

const TILES = [
  { icon: "⚔", label: "RPs",        path: "/rps" },
  { icon: "👤", label: "Characters", path: "/characters" },
  { icon: "🌍", label: "Worlds",     path: "/worlds" },
  { icon: "📋", label: "Templates",  path: "/templates" },
  { icon: "📦", label: "Archive",    path: "/archive" },
  { icon: "⚙",  label: "Settings",  path: "/settings" },
  { icon: "🔧", label: "Tools",      path: "/tools" },
];

const S = `
.home{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#0a0a0a;gap:0;position:relative;overflow:hidden;}
.home-grid{position:fixed;inset:0;pointer-events:none;background-image:linear-gradient(rgba(118,185,0,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(118,185,0,.025) 1px,transparent 1px);background-size:40px 40px;}
.home-inner{display:flex;flex-direction:column;align-items:center;gap:48px;position:relative;z-index:1;}
.home-logo{display:flex;flex-direction:column;align-items:center;gap:16px;}
.home-hex{width:56px;height:56px;background:#76b900;clip-path:polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);animation:pulse 3s ease-in-out infinite;}
@keyframes pulse{0%,100%{box-shadow:0 0 0 0 rgba(118,185,0,.3);}50%{box-shadow:0 0 0 12px rgba(118,185,0,.0);}}
.home-name{font-family:'Space Mono',monospace;font-size:28px;font-weight:700;color:#76b900;letter-spacing:6px;}
.home-sub{font-family:'Space Mono',monospace;font-size:10px;color:#444;letter-spacing:3px;}
.home-divider{width:300px;height:1px;background:linear-gradient(90deg,transparent,rgba(118,185,0,.3),transparent);}
.continue-btn{background:rgba(118,185,0,.12);border:1px solid rgba(118,185,0,.4);color:#76b900;padding:16px 40px;border-radius:8px;font-family:'Space Mono',monospace;font-size:14px;font-weight:700;letter-spacing:3px;cursor:pointer;transition:all .2s;min-width:280px;}
.continue-btn:hover:not(:disabled){background:rgba(118,185,0,.22);box-shadow:0 0 20px rgba(118,185,0,.2);border-color:#76b900;}
.continue-btn:disabled{opacity:.3;cursor:not-allowed;}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;max-width:480px;width:100%;}
.tile{background:#101010;border:1px solid rgba(118,185,0,.1);border-radius:8px;padding:16px 12px;display:flex;flex-direction:column;align-items:center;gap:6px;cursor:pointer;transition:all .18s;min-width:100px;}
.tile:hover{border-color:#76b900;background:rgba(118,185,0,.06);transform:translateY(-1px);}
.tile-icon{font-size:20px;line-height:1;}
.tile-label{font-family:'Space Mono',monospace;font-size:9px;color:#666;letter-spacing:1px;}
.tile:hover .tile-label{color:#76b900;}
.home-ver{position:fixed;bottom:14px;right:18px;font-family:'Space Mono',monospace;font-size:8px;color:#222;letter-spacing:1px;}
`;

export default function Home() {
  const navigate = useNavigate();
  const rpCount = useRPCount();
  const [lastRpId, setLastRpId] = useState<number | null>(null);

  useEffect(() => {
    getLastRpId().then(setLastRpId);
  }, []);

  const handleContinue = async () => {
    if (!lastRpId) return;
    const rp = await db.rps.get(lastRpId);
    if (rp) navigate(`/nchat/${lastRpId}`);
    else {
      const first = await db.rps.where("status").equals("active").first();
      if (first?.id) navigate(`/nchat/${first.id}`);
      else navigate("/rps");
    }
  };

  const canContinue = rpCount > 0;

  return (
    <div className="home">
      <style>{S}</style>
      <div className="home-grid" />
      <div className="home-inner">
        <div className="home-logo">
          <div className="home-hex" />
          <div style={{ textAlign: "center" }}>
            <div className="home-name">NCHAT FORGE</div>
            <div className="home-sub">ROLEPLAY STUDIO</div>
          </div>
        </div>

        <div className="home-divider" />

        <button className="continue-btn" onClick={handleContinue} disabled={!canContinue}>
          ▶ &nbsp; CONTINUE LAST RP
        </button>

        <div className="tiles">
          {TILES.map((t) => (
            <div key={t.path} className="tile" onClick={() => navigate(t.path)}>
              <span className="tile-icon">{t.icon}</span>
              <span className="tile-label">{t.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="home-ver">NCHAT FORGE STUDIO v1.0</div>
    </div>
  );
}
