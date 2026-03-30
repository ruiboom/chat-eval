# Chat Eval

A local-first web application for evaluating chatbot conversation logs using **LLM-as-a-judge** methodology. Build visual evaluation pipelines, run them against batches of chat data, and drill down into results — all from your browser with data stored locally.

## Table of Contents

- [Quick Start](#quick-start)
- [User Guide](#user-guide)
  - [1. Creating a Project](#1-creating-a-project)
  - [2. Uploading Chat Data](#2-uploading-chat-data)
  - [3. Building an Evaluation Pipeline](#3-building-an-evaluation-pipeline)
  - [4. Running an Evaluation](#4-running-an-evaluation)
  - [5. Viewing Results](#5-viewing-results)
- [Application Architecture](#application-architecture)
  - [Tech Stack](#tech-stack)
  - [Project Structure](#project-structure)
  - [Database Schema](#database-schema)
  - [Pipeline Data Model](#pipeline-data-model)
  - [LLM Abstraction](#llm-abstraction)
  - [Evaluation Engine](#evaluation-engine)
  - [CSV Import System](#csv-import-system)
- [Next Steps in Development](#next-steps-in-development)

---

## Quick Start

```bash
# Install dependencies
npm install

# Set your Anthropic API key
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env.local

# Generate and apply database migrations
npm run db:generate
npm run db:migrate

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to begin.

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Run production server |
| `npm run db:generate` | Generate migrations after schema changes |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:studio` | Open Drizzle Studio to inspect the database |

---

## User Guide

### 1. Creating a Project

Projects are the top-level organizational unit. Each project has its own chat data, pipelines, and evaluation results.

1. Navigate to the **home page** (`/`).
2. Click **New Project**.
3. Enter a **name** and optional **description**.
4. Configure **classification thresholds** (or keep the defaults):
   - **Good threshold** (default: 0.7) — scores at or above this are classified as "good".
   - **Neutral threshold** (default: 0.4) — scores between neutral and good are "neutral"; below neutral are "poor".
5. Click **Create**.

You can edit or delete projects from the home page at any time.

### 2. Uploading Chat Data

Chat data is organized into **batches** — groups of conversations uploaded together.

#### CSV Upload

From your project's **Data** tab:

1. Click **Upload CSV** or drag-and-drop a `.csv` file.
2. The system auto-detects two CSV formats:
   - **Single-row JSON format**: columns for `id`, `messages` (JSON array of `{role, content}` objects), and optionally `metadata` (JSON object).
   - **Multi-row format**: columns for `chat_id`, `role`, and `content`, where rows sharing a `chat_id` are grouped into one conversation.
3. If auto-detection fails, a **column mapper** appears. Map your columns to:
   - **User message** (required) — the user's input.
   - **Chatbot response** (required) — the chatbot's reply.
   - **Expected output** (optional) — a gold-standard response, accessible in prompts via `{{expected_output}}`.
   - **Conversation ID** (optional) — groups rows into multi-turn conversations.
   - Unmapped columns are preserved as metadata (accessible via `{{metadata}}`).

#### Paste Dialog

For quick testing, use the **Paste Chat** button to manually enter a single conversation in JSON format.

#### Managing Batches

- View all batches in the **Data** tab, showing name, chat count, source, and creation date.
- Click a batch to browse individual chats and their messages.
- Delete batches you no longer need (cascading delete removes all associated chats and results).

### 3. Building an Evaluation Pipeline

Pipelines define **how** your chats get evaluated. They are directed acyclic graphs (DAGs) built visually using a drag-and-drop canvas.

#### Opening the Pipeline Builder

1. Go to your project's **Pipeline** tab.
2. Click **New Pipeline** or select an existing one to edit.
3. The visual canvas opens with a **Start** node already placed.

#### Node Types

| Node | Purpose | Configuration |
|---|---|---|
| **Start** | Entry point (exactly one per pipeline) | None — fixed |
| **Judge** | Sends the chat to an LLM for evaluation | **Judge Prompt** (template with `{{chat_transcript}}`, `{{expected_output}}`, `{{metadata}}`), **Scoring Criteria** (min/max scale, rubric text), optional model/temperature overrides |
| **DeepEval** | Advanced multi-metric evaluation using the DeepEval library | Select metrics (relevancy, faithfulness, hallucination, bias, toxicity, etc.), configure thresholds and weights, choose aggregation strategy |
| **Classify** | Manual classification without LLM | Assign a fixed classification (good/neutral/poor) |
| **End** | Terminal node marking a pipeline path | Carries a classification label |

#### Connecting Nodes with Edges

- Drag from a node's output handle to another node's input handle to create an edge.
- **Conditional edges** route chats based on their score from the preceding judge node:
  - Operators: `>=`, `>`, `<=`, `<`, `between`, `default`
  - Values are normalized scores (0.0 to 1.0)
  - Every judge node must have at least one `default` (fallback) edge.

#### Example Pipeline

```
Start
  └─→ Judge: "Rate response helpfulness 1-10"
        ├─ score >= 0.7 → End (good)
        ├─ score >= 0.4 → Judge: "Rate response accuracy 1-10"
        │                    ├─ score >= 0.6 → End (neutral)
        │                    └─ default      → End (poor)
        └─ default       → End (poor)
```

#### Saving

Click **Save** to persist the pipeline. You can have multiple pipelines per project and choose which one to run.

### 4. Running an Evaluation

1. Go to your project's **Results** tab.
2. Select a **batch** (the chat data to evaluate) and a **pipeline** (the evaluation logic).
3. Click **Run Evaluation**.
4. A **progress bar** shows real-time status via server-sent events (SSE):
   - Chats processed / total chats
   - Current status (pending, running, completed, failed)
5. The system processes up to **5 chats concurrently** for throughput.
6. On completion, results are saved and a **CSV export is generated automatically**.

### 5. Viewing Results

#### Summary View

After a run completes, the summary shows:
- **Good / Neutral / Poor** counts and percentages.
- A **distribution bar** with color-coded segments (green / amber / red).

#### Per-Node Breakdown

A table showing aggregate results for each evaluation node in the pipeline — useful for identifying which evaluation step is the bottleneck.

#### Drill-Down

Click a node in the breakdown to see **per-chat results**:
- Individual scores (raw and normalized)
- Classification (good / neutral / poor)
- LLM commentary explaining the score
- Token usage and latency per call

#### CSV Export

Click **Export CSV** to download results as a spreadsheet (also auto-generated on run completion).

---

## Application Architecture

### Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 15 (App Router, Server Components, Route Handlers) |
| **Language** | TypeScript (strict mode) |
| **UI** | Tailwind CSS v4, shadcn/ui (zinc theme), Lucide icons |
| **Pipeline Builder** | @xyflow/react (React Flow v12) |
| **Database** | SQLite via better-sqlite3, managed with Drizzle ORM |
| **LLM** | @anthropic-ai/sdk (Claude) |
| **CSV Parsing** | Papa Parse with auto-format detection |
| **Validation** | Zod |
| **Notifications** | Sonner (toast) |

### Project Structure

```
src/
├── app/                          # Next.js App Router
│   ├── page.tsx                  # Home: project list
│   ├── projects/
│   │   ├── new/page.tsx          # Create project
│   │   └── [projectId]/
│   │       ├── page.tsx          # Project dashboard
│   │       ├── data/             # Batch upload & listing
│   │       ├── pipeline/         # Visual pipeline builder
│   │       └── results/          # Results & drill-down
│   └── api/
│       ├── projects/             # Project CRUD
│       ├── batches/              # Upload, preview, manage
│       ├── pipelines/            # Save/load definitions
│       ├── evaluations/          # Trigger runs, SSE progress
│       └── results/              # Query results
├── components/
│   ├── ui/                       # shadcn/ui primitives
│   ├── layout/                   # Sidebar, project nav
│   ├── projects/                 # Project CRUD components
│   ├── data/                     # CSV upload, column mapper, batch list
│   ├── pipeline/                 # React Flow canvas, custom nodes/edges
│   └── results/                  # Summary, breakdown, drill-down
├── lib/
│   ├── db/                       # Drizzle schema & connection
│   ├── llm/                      # LLM provider abstraction
│   ├── evaluation/               # Score parsing, classification, DAG runner
│   ├── csv/                      # CSV parser with auto-detection
│   └── utils/                    # ID generation helpers
└── types/                        # Shared TypeScript types
```

### Database Schema

All data is stored locally in `sqlite.db`. Seven tables with cascading foreign keys:

```
projects
  └── batches
  │     └── chats (messages as JSON, metadata as JSON)
  └── pipelines (definition as JSON)
  │     └── pipeline_nodes (denormalized index)
  └── evaluation_runs (status, progress, summary as JSON)
        └── evaluation_results (score, classification, commentary, tokens, latency)
```

| Table | Key Fields | Purpose |
|---|---|---|
| `projects` | name, description, goodThreshold, neutralThreshold | Top-level entity with classification thresholds |
| `batches` | projectId, name, source, chatCount | Group of uploaded chats |
| `chats` | batchId, externalId, messages, metadata | Individual conversations |
| `pipelines` | projectId, name, definition, isActive | Pipeline DAG definitions |
| `pipeline_nodes` | pipelineId, type, label, judgePrompt, scoringCriteria | Denormalized for JOIN queries |
| `evaluation_runs` | projectId, batchId, pipelineId, status, summary | Tracks a single evaluation execution |
| `evaluation_results` | runId, chatId, nodeId, score, classification, commentary | Per-chat, per-node result |

### Pipeline Data Model

Pipelines are stored as a `PipelineDefinition` JSON blob:

- **Nodes** have a `type` (start, judge, deepeval, classify, end), position, and type-specific config.
- **Edges** connect nodes with optional **conditions** that route chats based on normalized scores (0.0-1.0).
- **Scoring**: each judge node defines its own scale (e.g., 1-10). Raw scores are normalized to 0.0-1.0 using `normalizeScore(raw, min, max)`.
- **Classification**: normalized scores are mapped to good/neutral/poor using the project's thresholds.

### LLM Abstraction

All LLM calls go through a provider interface (`src/lib/llm/`):

```
LLMProvider.judge(request) → { score, rawScore, commentary, usage, latencyMs }
```

- **Anthropic provider** (default): uses `@anthropic-ai/sdk`, model configurable via env.
- **Mock provider**: returns deterministic results for testing.
- Judge responses follow the format `SCORE: <number>\nCOMMENTARY: <text>`. A fallback parser extracts the first number if the format is non-standard.

Adding a new provider requires implementing the `LLMProvider` interface and registering it in `src/lib/llm/provider.ts`.

### Evaluation Engine

The evaluation engine (`src/lib/evaluation/`) orchestrates runs:

1. **Trigger**: `POST /api/evaluations` creates a run record (status: `pending`).
2. **DAG traversal**: the runner walks from the start node, invoking LLM calls at judge nodes and routing via edge conditions.
3. **Concurrency**: a semaphore limits to 5 parallel LLM calls.
4. **Progress**: an SSE endpoint (`GET /api/evaluations/[runId]/stream`) pushes real-time updates to the client.
5. **DeepEval nodes**: generate a Python script dynamically and execute it via `child_process`.
6. **Completion**: aggregate summary is computed and stored on the run record.

### CSV Import System

Two-stage flow:

1. **Preview** (`POST /api/batches/preview`): attempts auto-detection of known formats. Returns `needs_mapping` with headers and sample rows if detection fails.
2. **Upload** (`POST /api/batches`): accepts multipart form data with the CSV file and optional `columnMapping` JSON. Parses, normalizes, and stores chats in the database.

---

## Next Steps in Development

### Short-Term

- **Error handling and resilience**: add retry logic for transient LLM failures, better error messages for invalid pipelines and malformed CSVs.
- **Loading and empty states**: polish skeleton loaders, empty-state illustrations, and inline validation feedback across all views.
- **Pipeline templates**: offer pre-built pipeline templates (e.g., "Helpfulness + Accuracy", "Safety Check") to reduce onboarding friction.
- **Batch comparison**: allow comparing results across multiple runs of the same batch with different pipelines or pipeline versions.

### Medium-Term

- **Multi-provider support**: add OpenAI, Google Gemini, and local model providers (Ollama) behind the existing LLM abstraction layer.
- **Prompt versioning**: track changes to judge prompts over time and link results back to specific prompt versions.
- **Bulk operations**: select and re-run failed chats, bulk-delete batches, bulk-export across runs.
- **Annotation / human review**: allow manual overrides of LLM judgments with human annotations and inter-rater agreement metrics.
- **Dashboard analytics**: project-level trends over time — score distributions, pass rates, regression detection.

### Long-Term

- **Team collaboration**: optional remote database backend (PostgreSQL) for shared access.
- **Webhook and CI integration**: trigger evaluations from CI/CD pipelines via API, post results to Slack or GitHub PRs.
- **Custom scoring functions**: support user-defined scoring logic (JavaScript or Python) in addition to LLM-as-a-judge.
- **A/B evaluation**: compare two chatbot versions side-by-side on the same batch, with statistical significance testing.
- **Plugin system**: allow community-contributed node types, import formats, and export destinations.
