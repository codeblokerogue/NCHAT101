# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

### nvrc-chat (React + Vite, preview path: /)
A multi-model AI chat app with:
- **Providers**: NVIDIA NIM, DeepSeek, Moonshot/Kimi (switchable)
- **Models**: Llama 4, DeepSeek V3/V4, Qwen3, Kimi K2, Mistral, Gemma, GLM, Nemotron, and more
- **Storage**: Local IndexedDB via Dexie (all chats stored in browser, no server DB needed)
- **Features**: Chat archiving, rolling summary, Canon Facts editor, DB browser, autocomplete, roleplay characters/lore, custom sampling params, streaming
- **API Keys**: Stored in localStorage per provider (NVIDIA: `nvapi-...`, DeepSeek: `sk-...`, Moonshot: `sk-...`)
- **Proxy routes**: `/nim-api` → NVIDIA, `/nim-poll` → NVIDIA poll, `/deepseek-api` → DeepSeek, `/moonshot-api` → Moonshot

### api-server (Express 5, preview path: /api)
Shared backend API server (not heavily used by nvrc-chat since chat is client-only).
