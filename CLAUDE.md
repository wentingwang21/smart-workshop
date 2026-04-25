# Workshop AI — Developer Guide for Claude

## Architecture

Full-stack TypeScript monorepo. Client and server share a single `package.json`.

- **Client**: React 19 + tRPC client, compiled by Vite. Entry: `client/src/main.tsx`.
- **Server**: Express + tRPC router, run with `tsx`. Entry: `server/_core/index.ts`.
- **Shared types** live in `shared/`.
- **DB**: Drizzle ORM against MySQL/TiDB. Schema: `drizzle/schema.ts`. Migrations: `pnpm db:push`.

## Key files

| File | Purpose |
|---|---|
| `client/src/lib/session.ts` | Section types, `NormalisedSection`, `SECTIONS` fallback, `GOAL_TYPES`, util functions |
| `client/src/pages/SessionPage.tsx` | Main session UI — all panels, synthesis flows, nav |
| `client/src/pages/Home.tsx` | Create/join wizard |
| `server/routers.ts` | All tRPC procedures — session, vision, execution, AI, roadmap |
| `server/db.ts` | Drizzle query helpers |
| `server/slideBuilder.ts` | Deterministic HTML slide deck builder |
| `drizzle/schema.ts` | Single source of truth for all DB tables and types |

## Section system

There are two kinds of sections:

1. **Legacy hardcoded** (`SECTIONS` in `session.ts`) — the original marketing effectiveness sections. Used as fallback when a session has no DB sections.
2. **Dynamic** (`session_sections` table) — AI-generated per session, stored in DB. Fetched via `trpc.session.getSections`.

Both are normalised to `NormalisedSection` via `normaliseSection()` before use in the UI.

## Session flow

```
Home (Create wizard: topic → sections preview → details → share code)
  └─► SessionPage
        ├─ Context sections (sticky board + AI insight per section)
        ├─ Vision sections  (sticky board + AI insight)
        │    └─ Vision Synthesis CTA → VisionTabPage
        ├─ Action sections  (sticky board + AI insight)
        │    └─ Synthesise Action CTA → ExecutionTabPage
        └─ FinalReportTabPage → slide deck
```

## AI insight auto-fetch

In `SessionPage`, a `useEffect` fires when `currentSection`, `sessionId`, or `normalisedSections.length` changes. It debounces 1.5s, finds the section's `aiSeedQuestion`, and fires `trpc.ai.query`. Results are cached in `aiInsightCache.current[sectionId]` to avoid re-fetching on tab switches.

## Layout constraints

The main layout is a `flex flex-col flex-1 min-h-0 overflow-hidden` chain. Every panel in the chain needs `min-h-0` to respect height constraints — without it, `flex-1` children overflow and push `shrink-0` footers (e.g. "Generate Summary" button) off-screen.

## Dynamic labels

`deriveVisionLabel(goalType)` and `deriveActionLabel(goalType)` in `SessionPage.tsx` map the session's `goalType` to appropriate output titles (e.g. "Product Roadmap" vs "Improvement Plan"). These feed into `buildPageTitle(topic, label)` to produce `"Team Activity — Action Plan"` style headings.

## Adding a new section phase

1. Add the phase to the `phaseColors` lookup in `SessionPage.tsx`.
2. Add it to the `["context", "discovery", "vision", "action", "execution"]` array in the nav renderer.
3. Update `getVisionSynthesisAfterIndex` / `getExecutionSynthesisAfterIndex` logic if needed.

## Commands

```bash
pnpm dev          # dev server (client + server, HMR)
pnpm build        # production build
pnpm check        # tsc --noEmit
pnpm test         # vitest
pnpm db:push      # generate + run migrations
```
