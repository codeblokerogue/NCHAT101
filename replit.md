# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Main artifact is **NCHAT Forge Studio** — a full-featured AI roleplay desktop app built with React + Vite.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5 (api-server artifact)
- **Database**: PostgreSQL + Drizzle ORM (api-server), Dexie IndexedDB (nvrc-chat)
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: Vite (React artifacts), esbuild (API server)

## Artifacts

### NCHAT Forge Studio (`artifacts/nvrc-chat`)
- **Kind**: web (React + Vite)
- **Theme**: Dark green — `#76b900` accent on `#0a0a0a` background
- **Font**: Space Mono (headings/labels) + DM Sans (body)
- **DB**: Dexie `forge-studio` (IndexedDB) — 6 tables: rps, chats, characters, worlds, templates, settings
- **Router**: React Router v6, 13 routes

**Screens (13 total):**
1. `/` — Home: logo + nav tiles + continue last RP
2. `/rps` — RP list with search, open/duplicate/archive/delete
3. `/rps/new` — New RP setup (or edit with `?edit=<id>`)
4. `/rps/:id` — RP detail page
5. `/nchat/:rpId` — **Core chat screen**: 4-layer prompt, streaming, WA bar, inline controls panel
6. `/characters` — Character library
7. `/characters/:id` — Character editor (new or edit)
8. `/worlds` — World library
9. `/worlds/:id` — World editor
10. `/templates` — Template library (rp/character/prompt tabs)
11. `/archive` — Archived RPs (restore/export/delete)
12. `/settings` — API keys, model config, WA config (4 tabs)
13. `/tools` — Export/import backup, diagnostics

**Core lib files:**
- `src/db.ts` — Dexie schema, helpers (addMessage, deleteMessage, duplicateRP, etc.)
- `src/lib/models.ts` — MODELS array (20+ models), getModel(), getProviderKey()
- `src/lib/api.ts` — buildPayload(), executeRequest(), streamResponse(), categorizeError()
- `src/lib/prompt.ts` — build4LayerPrompt() (4-layer XML/plain/cot), buildSummarizationPrompt(), WA prompts
- `src/lib/utils.ts` — est(), fmtTime(), similarity(), exportJson(), cn() etc.

**Hooks:**
- `src/hooks/useDB.ts` — useRPs, useRP, useCharacters, useWorld, useTemplates, useSetting, useRPCount
- `src/hooks/useMessages.ts` — Paginated infinite scroll (live last 50 + load earlier pages)
- `src/hooks/useWritingAssist.ts` — 4 WA modes: impersonate, continue, expand, AUTO (ghost inline)

**API Proxies (vite.config.ts):**
- `/nim-api` → `https://integrate.api.nvidia.com`
- `/nim-poll` → `https://api.nvcf.nvidia.com` (async polling)
- `/deepseek-api` → `https://api.deepseek.com`
- `/moonshot-api` → `https://api.moonshot.ai`

**Supported providers:** NVIDIA NIM (20+ models), DeepSeek, Moonshot (Kimi)

### API Server (`artifacts/api-server`)
- Express 5 + Zod + Drizzle ORM + PostgreSQL
- OpenAPI contract-first with Orval codegen

### Canvas (`artifacts/mockup-sandbox`)
- Vite component preview sandbox for canvas mockups

## Key Commands

```bash
# Type check entire workspace
pnpm run typecheck

# Run specific artifact
pnpm --filter @workspace/nvrc-chat run dev
pnpm --filter @workspace/api-server run dev

# API codegen
pnpm --filter @workspace/api-spec run codegen
```

## Architecture Notes

- CSS approach: Global variables in `index.css`, per-screen `<style>` tag with component-scoped CSS
- No Tailwind in nvrc-chat (pure CSS with design system variables)
- shadcn/ui components available but unused in main screens
- All API keys stored in Dexie `settings` table with `apikey:<provider>` keys
- Memory auto-summarization every 20 turns (background, non-blocking)
- Token budget: `<1,200 tok/turn` via 4-layer prompt compression
