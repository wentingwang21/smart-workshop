# Workshop AI — AI-Powered Workshop Facilitator

A real-time collaborative workshop tool where a moderator defines any topic, AI generates a tailored session structure, and teams work through it together — producing a structured vision statement and action plan.

---

## What it does

1. **Moderator creates a session** — enters a topic (e.g. "Q4 team offsite", "product launch strategy") and selects a goal type. AI generates 7 workshop sections organised into three phases.
2. **Team joins via code + password** — no accounts required for participants.
3. **Live session** — each section has a sticky-note board for team input and an AI research panel that auto-populates with relevant insights.
4. **Synthesis** — after the context + vision sections, AI synthesises all inputs into a structured vision statement. After the action sections, it produces an action plan / roadmap.
5. **Final report** — a combined document with vision, roadmap, and slide deck export.

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19 · TypeScript · Vite · Tailwind CSS v4 |
| API | tRPC v11 · Express |
| Database | MySQL / TiDB (Drizzle ORM) |
| AI | OpenAI-compatible chat completions API |
| Auth | JWT-based guest tokens (no OAuth required) |

## Project structure

```
├── client/src/
│   ├── pages/          # SessionPage, Home, SummaryPage
│   ├── components/     # StickyBoard, UI primitives
│   └── lib/            # session.ts (types, section defs, utils)
├── server/
│   ├── routers.ts      # All tRPC procedures
│   ├── db.ts           # Drizzle DB helpers
│   └── slideBuilder.ts # HTML slide deck generator
├── drizzle/
│   ├── schema.ts       # Table definitions
│   └── *.sql           # Migrations
└── shared/             # Shared types between client and server
```

## Setup

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your database URL, JWT secret, and LLM API key
```

### 3. Run database migrations

```bash
pnpm db:push
```

### 4. Start development server

```bash
pnpm dev
```

App runs at `http://localhost:3000`.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | MySQL/TiDB connection string |
| `JWT_SECRET` | ✅ | Secret for signing guest tokens |
| `BUILT_IN_FORGE_API_URL` | ✅ | LLM API base URL (OpenAI-compatible) |
| `BUILT_IN_FORGE_API_KEY` | ✅ | LLM API key |
| `OAUTH_SERVER_URL` | ☐ | OAuth server for moderator accounts |
| `OWNER_OPEN_ID` | ☐ | OpenID for the owner/admin account |

## Workshop framework

Sessions follow the **Context → Vision → Action** framework:

- **Context** (3 sections) — map the landscape, stakeholders, and constraints
- **Vision** (1 section) — define what success looks like
- **Action** (3 sections) — agree on priorities, plan, and next steps

The section content and AI prompts are generated dynamically per topic by the LLM, so the app adapts to any workshop subject.

## Goal types

| Type | Use case |
|---|---|
| Product / Feature Strategy | Define vision and build roadmap |
| Project Planning | Agree scope, milestones, owners |
| Team Decision | Align on a shared choice |
| Retrospective | Review and agree improvements |
| Brainstorm | Generate and prioritise ideas |
| Custom | Free-text, AI infers structure |

## Running tests

```bash
pnpm test
```

## Building for production

```bash
pnpm build
pnpm start
```

## License

MIT
