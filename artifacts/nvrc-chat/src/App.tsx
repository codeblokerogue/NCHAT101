import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Home from "./screens/Home";
import RPsList from "./screens/RPsList";
import RPDetail from "./screens/RPDetail";
import NewRPSetup from "./screens/NewRPSetup";
import NChat from "./screens/NChat";
import Characters from "./screens/Characters";
import CharEditor from "./screens/CharEditor";
import Worlds from "./screens/Worlds";
import WorldEditor from "./screens/WorldEditor";
import Templates from "./screens/Templates";
import Archive from "./screens/Archive";
import Settings from "./screens/Settings";
import Tools from "./screens/Tools";

const isElectron = window.navigator.userAgent.toLowerCase().includes('electron');
const base = isElectron ? "" : (import.meta.env.BASE_URL || "/").replace(/\/$/, "");

export default function App() {
  return (
    <BrowserRouter basename={base}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/rps" element={<RPsList />} />
        <Route path="/rps/new" element={<NewRPSetup />} />
        <Route path="/rps/:id" element={<RPDetail />} />
        <Route path="/nchat/:rpId" element={<NChat />} />
        <Route path="/characters" element={<Characters />} />
        <Route path="/characters/:id" element={<CharEditor />} />
        <Route path="/worlds" element={<Worlds />} />
        <Route path="/worlds/:id" element={<WorldEditor />} />
        <Route path="/templates" element={<Templates />} />
        <Route path="/archive" element={<Archive />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/tools" element={<Tools />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
