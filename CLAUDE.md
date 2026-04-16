# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Falcon** — mission control frontend for no-limitz.io engineering operations.
Branded for Squadron 16, Texas A&M Corps of Cadets (1993). Tagline: *Engineered to Fly.*

Two users (Billy + partner) share one deployed instance. Clerk handles auth with named logins so executions are tagged to whoever launched them.

## Commands

```bash
npm run dev          # start dev server (localhost:3000)
npm run build        # production build
npm run lint         # ESLint
npm run db:generate  # generate Drizzle migration from schema changes
npm run db:migrate   # apply migrations to local.db
npm run db:studio    # open Drizzle Studio (local DB browser)
```

## Stack

- **Next.js 16** (App Router, Turbopack) — note: `middleware.ts` is renamed to `proxy.ts` in Next.js 16; the named export must be `proxy`, not `default`
- **Clerk** — auth via `proxy.ts`; `@clerk/nextjs/server` for server components
- **Drizzle ORM + libSQL** — `lib/db/schema.ts` defines the schema; `lib/db/index.ts` exports `db`
- **Turso** in prod (same libSQL driver, set `DATABASE_URL` + `DATABASE_AUTH_TOKEN` env vars)
- **Tailwind CSS v4** — CSS-based config in `app/globals.css` (no `tailwind.config.js`)
- **shadcn/ui** — components in `components/ui/`
- **Octokit** — GitHub API client in `lib/github.ts`
- **SWR** — client-side polling for execution status in op detail page

## Architecture

```
app/
  (dashboard)/        # authenticated route group — all pages behind Clerk
    page.tsx          # Mission HQ (dashboard)
    repos/            # Fleet Registry — GitHub org repo list
      [repo]/issues/  # Issue browser with "Launch" button per issue
    launch/           # Op Launcher — builds SWE-AF API call, fires it, stores execution
    ops/              # Mission Control — all executions list
      [id]/           # Op Detail — live polling via SWR, DAG state, PR link
    prs/              # Landing Zone — open PRs across org, SWE-AF branches prioritized
    settings/         # Config status display + Clerk user management link
  api/
    github/repos/           # GET — list no-limitz org repos (server proxy, keeps token server-side)
    github/repos/[repo]/issues/ # GET — list issues for a repo
    ops/launch/             # POST — fires SWE-AF build, stores execution in DB
    ops/[id]/               # GET — polls AgentField, updates DB, returns merged state
  sign-in/ sign-up/   # Clerk hosted UI pages
lib/
  github.ts           # Octokit wrapper — listOrgRepos, listRepoIssues, listOrgPRs, etc.
  db/
    schema.ts         # executions table definition
    index.ts          # drizzle client (libSQL)
components/
  nav/
    sidebar.tsx       # Left nav — Falcon brand, route links, Squadron 16 footer
    topbar.tsx        # Per-page header — page title + Clerk UserButton
  ui/                 # shadcn/ui components
proxy.ts              # Clerk auth gate (replaces middleware.ts in Next.js 16)
drizzle/              # Generated SQL migrations
drizzle.config.ts     # Drizzle Kit config
```

## SWE-AF Integration

The backend is **AgentField SWE-AF** at `http://agentfield.nolimitz.io:8080`.

- **Launch:** `POST /api/v1/execute/async/swe-planner.build` → returns `execution_id`
- **Poll:** `GET /api/v1/execute/<id>` → returns current state including `dag_state`
- **Execution states:** `PENDING → PLANNING → EXECUTING → VERIFYING → COMPLETED | FAILED`
- **PR branch convention:** SWE-AF creates branches named `swe-af/...` — used in Landing Zone to filter/highlight SWE-AF PRs

The `api/ops/launch` route fires the AgentField call and stores the execution in local DB. The `api/ops/[id]` route polls AgentField on each request and updates the DB snapshot.

## Database

Single `executions` table. Local dev uses `file:local.db` (libSQL file). Prod uses Turso — same `@libsql/client` driver, different `DATABASE_URL`.

To add a column: edit `lib/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate`.

## Environment Variables

See `.env.example` for full list. Required before the app is functional:
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY` — from Clerk dashboard
- `GITHUB_TOKEN` — PAT with `repo` + `read:org` scopes for `no-limitz` org
- `AGENTFIELD_SERVER_URL` + `AGENTFIELD_API_KEY` — SWE-AF endpoint credentials

## Tailwind v4 Notes

No `tailwind.config.js`. All theme tokens live in `app/globals.css` under `@theme inline` and `:root`. Falcon-specific tokens: `--gold`, `--gold-muted`, `--maroon`, `--status-running/completed/failed/pending`.
