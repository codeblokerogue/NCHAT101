# NCHAT Forge Studio — Design Spec
**Date:** 2026-05-05  
**Status:** Approved, ready for implementation  
**Artifact:** `artifacts/nvrc-chat` (rebuilt in-place)

---

## Overview

NCHAT Forge Studio is a multi-screen AI roleplay management desktop application. It is a **standalone Windows program** — packaged as an Electron `.exe` installer. It runs in its own window, its own process. Not a browser tab.

Each screen is full-viewport and standalone — Home is the hub, navigation is always deliberate. The NCHAT dark green theme (`#76b900` on `#0a0a0a`) runs throughout every screen.

All data is stored locally in IndexedDB via Dexie. API calls go directly to NVIDIA NIM, DeepSeek, and Moonshot/Kimi.

---

## Build Sequence

1. **Phase 1 — Build Forge Studio** (React + Vite, all screens, full logic)  
   Runs in browser during development for fast iteration.

2. **Phase 2 — Electron packaging**  
   Wrap completed app in Electron with custom frameless window, tray icon, and `electron-builder` producing a Windows `.exe` installer.

---

## Approach

**Clean rewrite within the same `nvrc-chat` artifact.** The existing `App.tsx` (2,500 lines) is replaced with a clean architecture. What is preserved and ported:
- Model registry (20+ models, provider configs)
- API call logic (streaming, polling, NVIDIA/DeepSeek/Moonshot)
- WA logic (restructured into a proper hook)
- Dexie patterns (new schema, no migration from old DB)
- All UI theme styles and shadcn components

**Fresh database.** New Dexie schema named `forge-studio`. No migration from old chats.

---

## Section 1: File Structure

```
src/
├── App.tsx                        ← router only (React Router v6)
├── db.ts                          ← Forge Studio Dexie schema
├── lib/
│   ├── models.ts                  ← model registry + prompt style config
│   ├── api.ts                     ← API call helpers (stream, poll, etc.)
│   ├── prompt.ts                  ← 4-layer prompt builder + compressor
│   └── utils.ts                   ← token estimation, text helpers
├── hooks/
│   ├── useDB.ts                   ← useRPs(), useRP(), useCharacters(), useWorlds(), useSettings()
│   ├── useMessages.ts             ← useInfiniteMessages(rpId) → paginated Dexie hook
│   └── useWritingAssist.ts        ← WA hook (4 modes, ghost suggestion)
├── components/
│   └── ui/                        ← existing shadcn components (unchanged)
└── screens/
    ├── Home.tsx
    ├── RPsList.tsx
    ├── RPDetail.tsx
    ├── NewRPSetup.tsx
    ├── NChat.tsx
    ├── Characters.tsx
    ├── CharEditor.tsx
    ├── Worlds.tsx
    ├── WorldEditor.tsx
    ├── Templates.tsx
    ├── Archive.tsx
    ├── Settings.tsx
    └── Tools.tsx
```

---

## Section 2: Data Layer (Dexie Schema)

Fresh database named `forge-studio`. No migration from old `nvidia-rp-chat` DB.

```typescript
db.version(1).stores({
  rps: '++id, name, created, lastActive, status, worldId',
  // status: 'active' | 'archived'
  // fields: id, name, created, lastActive, status, worldId?,
  //         sysPrompt, lore, customInstructions, facts[],
  //         charIds[], model, generation{}, summary,
  //         memorySummary, coreSysCache,
  //         nextSeqNum, totalTurns, lastSeqNum

  characters: '++id, name',
  // global reusable library
  // fields: id, name, desc, tags[]

  worlds: '++id, name',
  // fields: id, name, desc, rules, factions[], locations[], timeline

  chats: '++id, rpId, seqNum, [rpId+seqNum], timestamp',
  // One row per message — full infinite history
  // fields: id, rpId, seqNum, role, content, timestamp, tokensEst

  settings: 'key',
  // key-value: API keys, model defaults, WA config, theme, lastRpId

  templates: '++id, type, name',
  // type: 'rp' | 'character' | 'prompt'
  // fields: id, type, name, data{}
});
```

**Key data decisions:**
- `chats` table uses `[rpId+seqNum]` compound index for fast page queries
- Characters and Worlds are global, referenced by id in RPs (`charIds[]`, `worldId`)
- `rps.coreSysCache` — stores pre-built XML system block, invalidated on RP edit
- `rps.memorySummary` — auto-generated every 20 turns
- `settings.lastRpId` — used by Home screen's Continue button
- Auto-archive trigger at >500 turns (RP becomes read-only + summary)

**Pagination query pattern:**
```typescript
// Load earlier messages (prev 50 before seqNum X)
db.chats
  .where('[rpId+seqNum]')
  .between([rpId, 0], [rpId, currentStart], true, false)
  .reverse()
  .limit(50)
  .toArray()
```

---

## Section 3: Routing

React Router v6. No shared shell. Every route is a full-viewport standalone screen.

```
/                → Home
/rps             → RPsList
/rps/new         → NewRPSetup
/rps/:id         → RPDetail
/nchat/:rpId     → NChat
/characters      → Characters
/characters/:id  → CharEditor  (id='new' for create)
/worlds          → Worlds
/worlds/:id      → WorldEditor (id='new' for create)
/templates       → Templates
/archive         → Archive
/settings        → Settings
/tools           → Tools
```

---

## Section 4: Screen Designs

### Home
```
NCHAT FORGE STUDIO

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

      [▶  CONTINUE LAST RP]
      (disabled + greyed if no RPs exist)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  [⚔ RPs]      [👤 Characters]   [🌍 Worlds]    [📋 Templates]
  [📦 Archive]  [⚙ Settings]     [🔧 Tools]
```
Continue Last RP reads `settings.lastRpId` → navigates to `/nchat/:id`.

---

### RPsList (`/rps`)
```
[← Home]   ROLEPLAY SESSIONS               [+ NEW RP]

Search: [___________]   Sort: [Recent ▾]

┌─────────────────────────────────────────┐
│ RP Name                                 │
│ Last active: 2h ago · 47 turns · llama4 │
│ [Open NCHAT]  [Edit]  [Archive]  [Dup]  │
└─────────────────────────────────────────┘
```
Shows only `status='active'` RPs.

---

### RPDetail (`/rps/:id`)
```
[← RPs]   RP NAME                    [Open in NCHAT ▶]

Created: ...  Last active: ...  Turns: 47  Model: llama4
World: World Name (or — none)
Characters: Jax, Mira, ...

System Prompt preview (truncated)
Lore preview (truncated)

[✏ Edit Setup]  [Duplicate]  [Archive]  [🗑 Delete]

--- Chat Preview (first 3 turns, read-only) ---
```

---

### NewRPSetup (`/rps/new`)
Single form (no wizard):
```
[← RPs]   NEW ROLEPLAY

Name:           [___________________]
Characters:     [Pick from library ▾]   (multi-select)
World:          [Pick from library ▾]   (optional)
System Prompt:  [textarea]
Lore / World:   [textarea]
Instructions:   [textarea]
Model:          [dropdown]

[Create & Open NCHAT]    [Create & Save to RPs]
```

---

### NChat (`/nchat/:rpId`)
Full-viewport. The core experience. No persistent nav.

```
[← RPs]  RP Name ✎   Turn 47/512  [Jump #] [Summary]   ████░░ 48%  [Model ▾]  [⚙ Controls]
─────────────────────────────────────────────────────────────────────────────────────────────
│ CONTROLS PANEL      │                        Chat messages                               │
│ (hidden by default, │   [Load 50 Earlier ↑]  (read-only older msgs)                     │
│  slides in on ⚙)   │                                                                    │
│                     │   User: "..."          [🔄][✏][📋][🗑]                            │
│  System Prompt      │   AI:   "..."          [🔄][✏][📋][🗑]                            │
│  Lore / World       │   ...                                                              │
│  Characters         │   (recent 50 live + editable)                                     │
│  Canon Facts        │                                                                    │
│  Instructions       ├────────────────────────────────────────────────────────────────────┤
│                     │  [🤖 Impersonate] [→ Continue] [📝 Expand] [AUTO ●] [⚙ WA]       │
│                     │  ┌──────────────────────────────────────────────────┐              │
│                     │  │ Type your action or dialogue...                  │              │
│                     │  │ ░░░ghost suggestion appears here░░░░░░░░░░░      │              │
│                     │  └──────────────────────────────────────────────────┘  [SEND]     │
└─────────────────────┴────────────────────────────────────────────────────────────────────┘
```

**Top bar:**
- Turn counter: `Turn 47/512` pulled from `rps.totalTurns`
- `[Jump #]` → seqNum input to jump to any turn
- `[Summary]` → condensed timeline view overlay

**Message window:**
- Live/editable: most recent 50 messages
- `[Load 50 Earlier ↑]` → fetches prev 50 from Dexie (read-only)
- Virtual list (react-window) for performance at 1000+ messages

**Per-message hover controls:**
- AI:   `[🔄 Regen] [✏ Edit] [📋 Copy] [🗑 Delete]`
- User: `[🔄 Resend] [✏ Edit] [📋 Copy] [🗑 Delete]`

**Session controls** (in Controls panel):
- `[↶ Rewind 1 turn]` `[🔄 Restart chat]` `[💾 Save checkpoint]`

---

### Characters (`/characters`)
```
[← Home]   CHARACTER LIBRARY         [+ CREATE]

Search: [___]   Filter: [tag ▾]

[Card: Name | desc preview | tags]
  [✏ Edit]  [🗑 Delete]  [Used in X RPs]
```

### CharEditor (`/characters/:id`)
```
[← Characters]   CHARACTER   [Save]  [Delete]

Name:        [___________]
Description: [textarea]
Tags:        [tag input]
```

### Worlds (`/worlds`) + WorldEditor (`/worlds/:id`)
Same card pattern as Characters. WorldEditor fields:
- Name, Description, Rules, Factions (list), Locations (list), Timeline (textarea)

### Templates (`/templates`)
Tabs: RP Templates | Character Templates | Prompt Presets.  
Each tab: list with [Use] [Edit] [Delete] + [+ Create].

### Archive (`/archive`)
```
[← Home]   ARCHIVE   (status='archived' RPs)

[Card: RP Name | archived date | turns]
  [↩ Restore]  [↗ Export JSON]  [🗑 Delete permanently]
```

### Settings (`/settings`)
```
[← Home]   SETTINGS

Tabs: General | Model/Provider | WA Config | Theme | Backup | About

Model/Provider:
  NVIDIA API Key:  [nvapi-...]  [Test]
  DeepSeek Key:    [sk-...]     [Test]
  Moonshot Key:    [sk-...]     [Test]
  Default model:   [dropdown]

WA Config:
  Per mode — Max tokens [slider] + Temperature [slider]
  Auto mode default: [toggle]
```

### Tools (`/tools`)
```
[← Home]   TOOLS

[📥 Import JSON]   Import full data backup
[📤 Export All]    Export all data as JSON
[🔍 Diagnostics]   DB stats: X RPs, Y chats, Z KB
[📋 Logs]          Recent errors / API log
```

---

## Section 5: Writing Assist (WA)

### `useWritingAssist` hook
```typescript
type WAMode = 'auto' | 'impersonate' | 'continue' | 'expand';

interface UseWritingAssistReturn {
  suggestion: string;
  loading: boolean;
  run: (mode: WAMode, input: string) => void;
  accept: () => string;   // returns accepted text, clears suggestion
  clear: () => void;
  abort: () => void;
}
```

### Mode config
| Mode | Temp | Max Tokens | Trigger |
|------|------|-----------|---------|
| auto | 0.82 | 250 | 500ms typing pause (min 12 chars) |
| impersonate | 0.95 | 900 | [🤖] button |
| continue | 0.95 | 700 | [→] button |
| expand | 0.88 | 3000 | [📝] button |

### Context (lightweight)
Last 16 non-system messages only. No lore dump. No XML wrap on WA calls.

### WA bar
```
[🤖 Impersonate]  [→ Continue]  [📝 Expand]  [AUTO ●]  [⚙ WA Settings]
```
`[AUTO ●]` — green dot = on, dim = off. Ghost suggestion: Tab to accept, Esc to dismiss.

---

## Section 6: Prompt Compression System (`lib/prompt.ts`)

### The problem
Current approach: full lore + all chars + full summary + history on every turn = 2,800+ tokens. Unpayable at 1k-word replies.

### 4-Layer Prompt System (target: ~1,200 tokens/turn)

**Layer A — CORE RP** (~200 tokens, cached per RP in `rps.coreSysCache`)
```typescript
const buildCoreSys = (rp: RPData): string => `
<RP>
  <RULES>${rp.sysPrompt || "Immersive collaborative roleplay. Stay in character."}</RULES>
  <WORLD>${rp.world?.desc?.slice(0, 150) || ""}</WORLD>
  <CHARS>
    ${rp.chars.map(c => `<CHAR id="${c.id}">${c.name}: ${c.desc.slice(0, 80)}</CHAR>`).join('\n')}
  </CHARS>
</RP>
Write naturally. Advance story. Match player tone. Stop at natural breaks.`
```
Cached in `rps.coreSysCache`. Invalidated on any RP edit.

**Layer B — STATE SUMMARY** (~350 tokens)
```
<MEMORY>
  Recent summary: {rp.memorySummary.slice(0, 300)}
  Key facts: {rp.facts.slice(0, 5).map(f => `- ${f}`).join('\n')}
</MEMORY>
```

**Layer C — RECENT TURNS** (~400 tokens, last 12 turns truncated)
```typescript
const buildTurnContext = (messages: Message[]): string => {
  const recent = messages.slice(-12);
  const activeChars = getActiveChars(recent); // only chars spoken in last 6 turns
  return `
<ACTIVE>${activeChars.join(', ')}</ACTIVE>
<RECENT>
  ${recent.map(t => `<${t.role}>${t.content.slice(0, 120)}</${t.role}>`).join('\n')}
</RECENT>
<STATE>
  Summary: ${summary.slice(0, 200)}
  Key facts: ${facts.slice(0, 150)}
</STATE>`;
};
```

**Layer D — CURRENT INPUT** (~200 tokens)
```
<CURRENT>
  Input: {input.slice(0, 180)}
  Continue from: {lastAI.slice(-100)}
</CURRENT>
```

### Token budget enforcement
```typescript
function build4LayerPrompt(rp, messages, input): ChatMessage[] {
  // Always enforces < 1200 tokens total context
  // Trims Layer C first (reduce recent turns) if over budget
  // Never trims Layer A or D
}
```

### Model-specific prompt styles
Each model in the registry gets a `promptStyle` field:

| Model family | `promptStyle` | Temp | Special |
|---|---|---|---|
| Llama 4, Llama 3.x | `'xml'` | 0.78 | XML tags, `<RECENT>` strict |
| DeepSeek | `'cot'` | 1.0 | `thinking: true`, chain-of-thought |
| Kimi (direct) | `'plain'` | 0.60 | No XML, short prompts |
| Nemotron | `'json'` | 0.75 | `response_format: json` |
| Others | `'xml'` | model default | XML fallback |

```typescript
interface ModelConfig {
  // ... existing fields ...
  promptStyle: 'xml' | 'cot' | 'plain' | 'json';
}
```

### Memory layer
- `rps.memorySummary` — auto-generated every 20 turns via a background model call
- `rp.facts[]` — editable list, shown in MemSight panel (inside Controls panel)
- Auto-archive: RPs with >500 turns become read-only with a summary pinned at top

### Token savings
```
BEFORE: ~2,800 tokens/turn (sys 800 + history 1,400 + input 600)
AFTER:  ~1,200 tokens/turn (core 200 + state 350 + recent 400 + input 200 + slack)

→ 57% reduction
→ 2× faster generation on 4k context models
→ Cleaner, less repetitive output
```

---

## Section 7: Electron Packaging (Phase 2)

After Forge Studio is complete and working in-browser:

- Electron wrapper with **frameless window** (custom title bar in NCHAT theme)
- `electron-builder` targeting Windows x64 → `.exe` NSIS installer
- Single-file install, no Node.js required by end user
- App icon + system tray icon
- Global shortcuts: `Ctrl+Shift+N` new RP, `Esc` back/home, `Tab` accept WA

Deliverable: `NCHAT-Forge-Studio-Setup.exe` (~60–80 MB).

---

## Success Criteria

- Home → NCHAT in under 5 clicks
- All screens navigate without page reload
- WA suggestions appear within 10s (longer acceptable for large inputs)
- No persistent sidebars — every screen owns its full viewport
- NCHAT theme consistent across all 13 screens
- All data persists in IndexedDB across sessions
- Standalone Windows `.exe` installer works on Windows 10 x64
- Prompt always stays under 1,200 tokens (enforced, never truncated silently)
- Turn counter and Load Earlier work correctly at 500+ turns

---

## Build Priority

### Phase 1 — Forge Studio (browser)
1. `db.ts` — new schema
2. `lib/models.ts` — model registry with `promptStyle`
3. `lib/api.ts` — API helpers
4. `lib/utils.ts` — token estimation
5. `lib/prompt.ts` — 4-layer prompt builder + compressor
6. `hooks/useDB.ts` — Dexie live queries
7. `hooks/useMessages.ts` — paginated infinite scroll hook
8. `hooks/useWritingAssist.ts` — WA hook
9. `App.tsx` — React Router v6
10. `screens/Home.tsx`
11. `screens/RPsList.tsx`, `RPDetail.tsx`, `NewRPSetup.tsx`
12. `screens/NChat.tsx` — core chat, all message + WA logic
13. `screens/Characters.tsx`, `CharEditor.tsx`
14. `screens/Worlds.tsx`, `WorldEditor.tsx`
15. `screens/Templates.tsx`, `Archive.tsx`
16. `screens/Settings.tsx`, `Tools.tsx`

### Phase 2 — Electron packaging
17. Electron main process + frameless window
18. `electron-builder` config → Windows `.exe` installer
19. Tray icon, global shortcuts, title bar
