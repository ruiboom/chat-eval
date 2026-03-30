# Chat Eval — Development Guide

Local-first app for evaluating chatbot conversation logs using LLM-as-a-judge methodology.

## Quick Start

```bash
npm install
npm run dev          # Start dev server (Turbopack)
npm run db:generate  # Generate migrations after schema changes
npm run db:migrate   # Apply migrations
npm run db:studio    # Open Drizzle Studio to inspect DB
npm run build        # Production build
```

Set `ANTHROPIC_API_KEY` in `.env.local` before running evaluations.

## Tech Stack

- **Next.js 15** (App Router, Server Components, Route Handlers)
- **TypeScript** strict mode
- **Tailwind CSS v4** + **shadcn/ui** (zinc base, components in `src/components/ui/`)
- **@xyflow/react** (React Flow v12) for the pipeline builder
- **Drizzle ORM** + **SQLite** (better-sqlite3) — local file DB (`sqlite.db`)
- **@anthropic-ai/sdk** — abstracted behind `src/lib/llm/` provider interface
- **Papa Parse** for CSV parsing with auto-format detection
- **Zod** for validation

## Project Structure

```
src/
├── app/                        # Next.js App Router pages + API routes
│   ├── layout.tsx              # Root layout (TooltipProvider, Toaster)
│   ├── page.tsx                # Home: project list
│   ├── projects/
│   │   ├── new/page.tsx
│   │   └── [projectId]/
│   │       ├── layout.tsx      # Project-level sidebar nav
│   │       ├── page.tsx        # Project dashboard
│   │       ├── data/           # Batch upload + listing
│   │       ├── pipeline/       # Visual pipeline builder
│   │       └── results/        # Results + drill-down
│   └── api/
│       ├── projects/           # CRUD
│       ├── batches/            # Upload + manage
│       ├── pipelines/          # Save/load pipeline definitions
│       ├── evaluations/        # Trigger runs + SSE progress
│       └── results/            # Query results
├── components/
│   ├── ui/                     # shadcn/ui primitives (DO NOT edit directly)
│   ├── layout/                 # Sidebar, header, project nav
│   ├── projects/               # Project CRUD components
│   ├── data/                   # CSV upload, paste dialog, batch list
│   ├── pipeline/               # React Flow canvas, custom nodes/edges
│   └── results/                # Summary, breakdown, drill-down views
├── lib/
│   ├── db/
│   │   ├── schema.ts           # Drizzle table definitions (7 tables)
│   │   └── index.ts            # DB connection singleton
│   ├── llm/
│   │   ├── types.ts            # LLMProvider interface
│   │   ├── provider.ts         # Factory: getProvider()
│   │   ├── anthropic.ts        # Anthropic Claude implementation
│   │   └── mock.ts             # Mock provider for testing
│   ├── evaluation/
│   │   ├── score-parser.ts     # Parse SCORE/COMMENTARY from LLM output
│   │   ├── classifier.ts       # Map normalized scores to good/neutral/poor
│   │   └── prompt-builder.ts   # Build judge prompts from templates
│   ├── csv/
│   │   └── parser.ts           # Auto-detect CSV format, normalize to chats
│   └── utils/
│       └── id.ts               # ID generation
└── types/
    ├── pipeline.ts             # PipelineDefinition, nodes, edges, conditions
    ├── evaluation.ts           # RunStatus, Classification, RunSummary
    └── chat.ts                 # ChatMessage type
```

## Database Schema

7 tables in `src/lib/db/schema.ts`. All IDs are text. Cascading deletes on FKs.

| Table | Key Fields | Purpose |
|---|---|---|
| `projects` | name, description, goodThreshold, neutralThreshold | Top-level entity with per-project classification thresholds |
| `batches` | projectId, name, source, chatCount | Group of chats uploaded together |
| `chats` | batchId, externalId, messages (JSON), metadata (JSON) | Individual chat dialogues |
| `pipelines` | projectId, name, definition (JSON), isActive | Pipeline DAG definitions |
| `pipeline_nodes` | pipelineId, type, label, judgePrompt, scoringCriteria | Denormalized node index for JOIN queries |
| `evaluation_runs` | projectId, batchId, pipelineId, status, summary (JSON) | One run = one batch through one pipeline |
| `evaluation_results` | runId, chatId, nodeId, score, classification, commentary | Per-chat per-node evaluation result |

After schema changes: `npm run db:generate && npm run db:migrate`

## Pipeline Data Model

Stored as JSON (`PipelineDefinition`) in the `pipelines.definition` column.

**Node types:**
- `start` — exactly 1, fixed, no config
- `judge` — LLM eval prompt with `judgePrompt` (supports `{{chat_transcript}}`, `{{expected_output}}`, `{{metadata}}`), `scoringCriteria` (scale, rubric)
- `end` — terminal, carries `classification`: `"good"` | `"neutral"` | `"poor"`

**Edge conditions** (routing by score threshold):
- Operators: `>=`, `>`, `<=`, `<`, `between`, `default`
- Values are 0.0–1.0 (normalized scores)
- Each judge node must have a `default` fallback edge

**Scoring:** Each judge node defines its own scale (e.g. 1–10). Scores are normalized to 0.0–1.0 internally using `normalizeScore(score, min, max)`.

**Classification thresholds** are per-project (stored on `projects` table):
- `>= goodThreshold` → good (green)
- `>= neutralThreshold` → neutral (amber)
- `< neutralThreshold` → poor (red)
- Defaults: good=0.7, neutral=0.4

## LLM Abstraction

All LLM calls go through `getProvider().judge(request)` from `src/lib/llm/provider.ts`.

To add a new provider:
1. Implement `LLMProvider` interface from `src/lib/llm/types.ts`
2. Register in the `providers` map in `src/lib/llm/provider.ts`

Current providers: `anthropic` (default), `mock` (testing).

Judge responses must follow format: `SCORE: <number>\nCOMMENTARY: <text>`. The `score-parser.ts` handles both structured and fallback extraction.

## CSV Import

`src/lib/csv/parser.ts` handles CSV ingestion with a two-step flow:

**Step 1 — Auto-detect** (`parseCsvFirstPass`): Tries two known formats:
- Single-row JSON: `id, messages (JSON array), metadata (JSON object)`
- Multi-row: `chat_id, role, content` grouped by chat_id

**Step 2 — Column mapper** (if auto-detect fails): Returns `needs_mapping` with headers + preview rows. The UI (`src/components/data/column-mapper.tsx`) shows a picker for:

| Mapping | Required | Description |
|---|---|---|
| **User message** | Yes | The user's input / utterance |
| **Chatbot response** | Yes | The chatbot's actual response |
| **Expected output** | No | Gold-standard / ideal response (stored in metadata as `expected_output`, available in prompts via `{{expected_output}}`) |
| **Conversation ID** | No | Groups rows into multi-turn conversations |

Any unmapped columns are preserved as metadata (available via `{{metadata}}` in prompts).

**API flow**: Upload hits `POST /api/batches/preview` first (JSON body with `csvText`) to check format. If `needs_mapping`, client shows mapper. Then `POST /api/batches` (multipart) with optional `columnMapping` JSON field.

## Evaluation Execution Flow

1. `POST /api/evaluations` → creates run (status: `pending`)
2. Server starts async processing (non-blocking response)
3. Client subscribes to `GET /api/evaluations/[runId]/stream` (SSE)
4. DAG runner traverses: start → judge nodes (LLM calls) → routing by score → end node
5. Results written per-chat per-node to `evaluation_results`
6. Concurrency: 5 parallel LLM calls (semaphore)
7. On completion: summary aggregated and stored on run record

## Conventions

- **Server Components by default.** Only use `"use client"` for interactive components (pipeline builder, forms, result filters).
- **API routes** return JSON. Use `NextResponse.json()`.
- **IDs** generated with `generateId()` from `src/lib/utils/id.ts`.
- **shadcn/ui components** live in `src/components/ui/` — add new ones with `npx shadcn@latest add <name>`.
- **Import alias:** `@/*` maps to `src/*`.
- **No global state library.** Server Components for data, React state/context for client interactivity.

## Build Order (remaining phases)

1. ~~Foundation~~ (done: scaffold, deps, schema, types, LLM layer, CSV parser)
2. **Projects CRUD** — home page, create/edit/delete, API routes
3. **Data Ingest** — CSV upload, paste dialog, batch listing, chat viewer
4. **Pipeline Builder** — React Flow canvas, custom nodes/edges, save/load, DAG validation
5. **Evaluation Engine** — DAG runner, evaluation API, SSE progress
6. **Results** — batch summary, per-node breakdown, drill-down
7. **Polish** — error handling, loading states, empty states
