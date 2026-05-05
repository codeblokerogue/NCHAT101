# NCHAT Forge Studio — Design Spec
**Date:** 2026-05-05  
**Status:** Approved, ready for implementation  
**Artifact:** `artifacts/nvrc-chat` (rebuilt in-place)

---

## Overview

NCHAT Forge Studio is a multi-screen, browser-based AI roleplay management app. It replaces the current single-page NCHAT app with a fully structured multi-screen experience. Each screen is full-viewport and standalone — Home is the hub, navigation is always deliberate. The NCHAT dark green theme (`#76b900` on `#0a0a0a`) runs throughout every screen.

Runs entirely in the browser. No Electron, no backend. All data is stored locally in IndexedDB via Dexie. API calls go directly to NVIDIA NIM, DeepSeek, and Moonshot/Kimi via the existing Vite proxy.

---

## Approach

**Clean rewrite within the same `nvrc-chat` artifact.** The existing `App.tsx` (2,500 lines) is replaced with a clean architecture. What is preserved and ported:
- Model registry (20+ models, provider configs)
- API call logic (streaming, polling, NVIDIA/DeepSeek/Moonshot)
- WA logic (restructured into a proper hook)
- Dexie patterns (new schema, no migration)
- All UI theme styles and shadcn components

**Fresh database.** New Dexie schema, no migration from old chats.

---

## Section 1: File Structure

```
src/
├── App.tsx                        ← router only (React Router v6)
├── db.ts                          ← Forge Studio Dexie schema
├── lib/
│   ├── models.ts                  ← model registry (all providers)
│   ├── api.ts                     ← API call helpers (stream, poll, etc.)
│   └── utils.ts                   ← token estimation, text helpers
├── hooks/
│   ├── useDB.ts                   ← useRPs(), useRP(), useCharacters(), useWorlds(), useSettings()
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
  //         sysPrompt, lore, customInstructions, facts,
  //         charIds[], model, generation{}, summary,
  //         nextSeqNum, totalTurns

  characters: '++id, name',
  // fields: id, name, desc, tags[]
  // global reusable library — assigned to RPs by id reference

  worlds: '++id, name',
  // fields: id, name, desc, rules, factions[], locations[], timeline

  messages: '[rpId+seqNum], rpId',
  // fields: rpId, seqNum, role, content, ts, tokensEst
  // full infinite history per RP — no in-memory cap

  settings: 'key',
  // key-value store for: API keys per provider, model defaults,
  // WA config per mode, theme, backup settings, lastRpId

  templates: '++id, type, name',
  // type: 'rp' | 'character' | 'prompt'
  // fields: id, type, name, data{}
});
```

**Key data decisions:**
- Characters and Worlds are global entities, referenced by id in RPs (`charIds[]`, `worldId`)
- Messages are stored individually (not as array in RP record) — enables infinite scroll
- Settings are a flat key-value table — simple reads/writes, no joins
- `lastRpId` stored in settings — used by Home screen's Continue button

---

## Section 3: Routing

React Router v6. Every route renders a full-viewport screen component with no shared shell.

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
The hub. First screen on launch.

```
NCHAT FORGE STUDIO        (logo + tagline, centered or top-left)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

      [▶  CONTINUE LAST RP]       ← large primary button
                                    disabled + greyed if no RPs exist

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  [⚔ RPs]      [👤 Characters]   [🌍 Worlds]    [📋 Templates]
  [📦 Archive]  [⚙ Settings]     [🔧 Tools]
```

- CONTINUE LAST RP reads `settings.lastRpId` → navigates to `/nchat/:id`
- Nav buttons are large clickable tiles, NCHAT-themed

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
... (one card per RP, only 'active' status)
```

---

### RPDetail (`/rps/:id`)
```
[← RPs]   RP NAME                    [Open in NCHAT ▶]

Created: ...   Last active: ...   Turns: 47   Model: llama4
World: World Name (or — none)
Characters: Jax, Mira, ...

System Prompt preview (truncated)
Lore preview (truncated)

[✏ Edit Setup]  [Duplicate]  [Archive]  [🗑 Delete]

--- Chat Preview (first 3 turns, read-only) ---
```

---

### NewRPSetup (`/rps/new`)
Single-page form (not a multi-step wizard — simpler):
```
[← RPs]   NEW ROLEPLAY

Name:           [___________________]
Characters:     [Pick from library ▾]  (multi-select)
World:          [Pick from library ▾]  (optional)
System Prompt:  [textarea]
Lore / World:   [textarea]
Instructions:   [textarea]
Model:          [dropdown]

[Create & Open NCHAT]    [Create & Save to RPs]
```

---

### NChat (`/nchat/:rpId`)
Full-viewport, immersive. The core experience.

```
[← RPs]  RP Name ✎   [💾 Save] [↗ Export]   ████░░ 48%  [Model ▾]  [⚙ Controls]
─────────────────────────────────────────────────────────────────────────────────
│                    │                                                           │
│  CONTROLS PANEL    │              Chat messages                                │
│  (hidden by default│                                                           │
│   slides in from   │    [Load Earlier ↑]  (fetches prev 50 msgs from Dexie)   │
│   left on toggle)  │                                                           │
│                    │    User: "..."                                            │
│  System Prompt     │    AI:   "..."    [🔄][✏][📋][🗑]                        │
│  Lore / World      │    User: "..."    [🔄][✏][📋][🗑]                        │
│  Characters        │    ...                                                    │
│  Canon Facts       │                                                           │
│  Instructions      │                                                           │
│                    ├───────────────────────────────────────────────────────────┤
│                    │  [🤖 Impersonate] [→ Continue] [📝 Expand] [AUTO ●] [⚙] │
│                    │  ┌───────────────────────────────────────────────┐       │
│                    │  │ Type your action or dialogue...               │       │
│                    │  │ ░░░ghost suggestion appears here░░░░░░░░░░░░  │       │
│                    │  └───────────────────────────────────────────────┘[SEND]│
└────────────────────┴───────────────────────────────────────────────────────── ┘
```

**Per-message hover controls:**
- AI message:   `[🔄 Regen]  [✏ Edit]  [📋 Copy]  [🗑 Delete]`
- User message: `[🔄 Resend] [✏ Edit]  [📋 Copy]  [🗑 Delete]`

**Session controls** (in top bar or Controls panel):
- `[↶ Rewind 1 turn]` `[🔄 Restart chat]` `[💾 Save checkpoint]`

**Message loading:**
- Live window: most recent 50 messages rendered
- `[Load Earlier ↑]` fetches previous 50 from Dexie (read-only, no edit)
- Messages auto-saved to Dexie on every send/receive

---

### Characters (`/characters`)
```
[← Home]   CHARACTER LIBRARY         [+ CREATE]

Search: [___]   Filter: [tag ▾]

[Card: Name | desc preview | tags]
  [✏ Edit]  [🗑 Delete]  [Used in X RPs]
```

---

### CharEditor (`/characters/:id`)
```
[← Characters]   CHARACTER   [Save]  [Delete]

Name:        [___________]
Description: [textarea — background, personality, voice]
Tags:        [tag input]
```

---

### Worlds (`/worlds`) + WorldEditor (`/worlds/:id`)
Same pattern as Characters. WorldEditor fields:
- Name, Description, Rules, Factions (list), Locations (list), Timeline (textarea)

---

### Templates (`/templates`)
```
[← Home]   TEMPLATES

Tabs: [RP Templates]  [Character Templates]  [Prompt Presets]

Each tab: list of templates with [Use] [Edit] [Delete]
[+ Create Template] per tab
```

---

### Archive (`/archive`)
```
[← Home]   ARCHIVE

Archived RPs (status='archived')

[Card: RP Name | archived date | turns]
  [↩ Restore]  [↗ Export JSON]  [🗑 Delete permanently]
```

---

### Settings (`/settings`)
```
[← Home]   SETTINGS

Tabs: General | Model/Provider | WA Config | Theme | Backup | About

Model/Provider tab:
  NVIDIA API Key:   [nvapi-... ] [Test]
  DeepSeek Key:     [sk-...    ] [Test]
  Moonshot Key:     [sk-...    ] [Test]
  Default model:    [dropdown]

WA Config tab:
  Per mode (auto / impersonate / continue / expand):
    Max tokens: [slider]
    Temperature: [slider]
  Auto mode: [toggle on/off by default]
```

---

### Tools (`/tools`)
```
[← Home]   TOOLS

[📥 Import JSON]    Import full data backup
[📤 Export All]     Export all RPs, chars, worlds, settings as JSON
[🔍 Diagnostics]    DB stats: X RPs, Y messages, Z KB used
[📋 Logs]           Recent errors / API call log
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

| Mode | Temp | Max Tokens | Auto-trigger |
|------|------|-----------|--------------|
| auto | 0.82 | 250 | 500ms pause after typing (min 12 chars) |
| impersonate | 0.95 | 900 | Manual ([🤖] button) |
| continue | 0.95 | 700 | Manual ([→] button) |
| expand | 0.88 | 3000 | Manual ([📝] button) |

### Context (lightweight — no lore dump)
```typescript
function getWAContext(messages: Message[], input: string) {
  return {
    recent: messages.slice(-16).filter(m => m.role !== 'system'),
    lastAI: lastAssistantMessage?.content.slice(-200),
    input,
  };
}
```

### Mode prompts
```
auto:        "...{recent}\nContinue input seamlessly:"
impersonate: "...{recent}\nWrite PLAYER action/dialogue only:"
continue:    "...{recent}\nExtend exactly from input end:"
expand:      "...{recent}\nExpand skeleton → detailed prose:"
```

### Ghost suggestion UI
- Faded text appears inline below the input
- `Tab` → accept (appends to input)
- `Esc` → dismiss
- All 4 modes use same ghost UI — no popups

### WA bar layout
```
[🤖 Impersonate]  [→ Continue]  [📝 Expand]  [AUTO ●]  [⚙ WA Settings]
```
- `[AUTO ●]` — green dot = on, dim = off, one click to toggle

---

## Section 6: Theme

NCHAT dark green theme throughout every screen:
- Background: `#0a0a0a` / `#0d0d0d`
- Accent: `#76b900` (NVIDIA green)
- Font: `Space Mono` (labels/mono) + `DM Sans` (body)
- Grid background texture (existing CSS) on all screens
- Borders: `rgba(118,185,0,0.14)`

---

## Build Priority

1. `db.ts` — new schema
2. `lib/models.ts`, `lib/api.ts`, `lib/utils.ts` — extract from old App.tsx
3. `hooks/useDB.ts` — Dexie live queries
4. `hooks/useWritingAssist.ts` — WA hook
5. `App.tsx` — router setup
6. `screens/Home.tsx`
7. `screens/RPsList.tsx`, `RPDetail.tsx`, `NewRPSetup.tsx`
8. `screens/NChat.tsx` — core chat, port from old App.tsx
9. `screens/Characters.tsx`, `CharEditor.tsx`
10. `screens/Worlds.tsx`, `WorldEditor.tsx`
11. `screens/Templates.tsx`, `Archive.tsx`
12. `screens/Settings.tsx`, `Tools.tsx`

---

## Success Criteria

- Home → NCHAT in under 3 clicks
- All screens navigate without page reload
- WA suggestions appear within 10s
- No persistent shell — every screen owns its full viewport
- NCHAT theme consistent across all 13 screens
- All data persists in IndexedDB across sessions
- Standalone build works as a local Windows zip (existing setup)
