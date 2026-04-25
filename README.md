# Smart-workshop

The AI-powered workshop tool for moderators and facilitators. Define your topic, invite your team — Smart-workshop handles the rest.

Running a great workshop normally means hours of prep, frantic note-taking during the session, and a full afternoon writing up the output. Smart-workshop collapses all of that into one place: AI brings the external research, captures and synthesises your team's input in real time, and hands you a ready-to-share report the moment the session ends.

---

## What it does

**For the moderator / facilitator:**
- Describe your topic and goal — AI generates a full session structure in seconds, no agenda-building required
- Each section comes pre-loaded with relevant external research and context, so the room starts informed
- A live AI panel summarises team input as sticky notes are added — no manual note-taking
- One click produces a structured vision statement or action plan from everything the team contributed
- Walk out of the room with a shareable report: vision, decisions, roadmap, and slide deck — already written

**For participants:**
- Join with a 6-character code and password — no account or app download needed
- Add ideas as sticky notes in real time alongside the rest of the team
- See the AI synthesis as it builds, so everyone leaves aligned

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
