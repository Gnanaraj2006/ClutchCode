# DSA Arena — AGENTS.md

## Project Summary
Production-ready real-time 1v1 and 2v2 DSA Battle platform ("DSA Arena") built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase. Designed for Vercel deployment (serverless-safe).

## Core Rules (Do Not Violate)
- **No persistent WebSockets on Vercel.** All live room/battle updates use Supabase Realtime (Channels + Presence + Postgres Changes). No custom WS server.
- **Never execute untrusted code on Vercel.** Code execution goes through Judge0 via server-side Route Handlers only (`/api/run`, `/api/submit`). Judge0 keys are server-only env vars.
- **Hidden test cases are server-only.** `test_cases` with `is_hidden = true` are never exposed to clients. RLS allows public read only for `is_hidden = false`. Server uses `SUPABASE_SERVICE_ROLE_KEY` to read hidden cases.
- **Ratings/results/violations are server-authoritative.** RLS prevents users from updating their own ratings, match results, or violation counts. Finalization and Elo updates happen in server routes using the service role.
- **Time is server-authoritative.** Match timers use `started_at` / `ends_at` (UTC) stored in DB. Clients only display countdowns derived from server timestamps.
- **Rate limiting.** `/api/run` and `/api/submit` enforce max 1 request per 3 seconds per user (DB-backed sliding window via `api_rate_limits`).

## Tech Stack
- Next.js (App Router) + TypeScript + Tailwind CSS
- Supabase: PostgreSQL, Auth (email/GitHub/Google), Realtime Channels/Presence, RLS
- Monaco Editor: `@monaco-editor/react` (dark theme; Java/C++/Python)
- Judge0 CE API (or compatible) for code execution
- Validation: `zod`
- Icons: `lucide-react`
- Charts: `recharts`

## Architecture

### Data Model (Supabase/Postgres)
- `profiles`: user profile + ratings (`rating_1v1`, `rating_2v2`), stats, streaks, handles. Linked to `auth.users`.
- `problems`: problem bank (slug, title, difficulty, topics, statement/constraints markdown, limits, starter_code jsonb, is_active).
- `test_cases`: sample + hidden cases per problem. RLS: public can select only non-hidden.
- `rooms`: lobby/room state (code, mode, config, status, creator). 
- `room_participants`: users in room, team (ALPHA/BETA), ready state.
- `room_messages`: lobby chat.
- `matches`: actual battle instance (room_id, mode, status, started_at, ends_at, problem_ids, winner info).
- `match_players`: per-user match participation (team, rating_before/after, result, score, penalty_ms).
- `match_problem_results`: per-team/user solve state per problem (accepted_at, attempts, penalty).
- `submissions`: code submissions + verdicts + runtime/memory.
- `match_violations`: integrity events (event_type, metadata, created_at). Server-only inserts/aggregation.
- `rating_history`: rating snapshots after finalized matches (for profile chart).
- `api_rate_limits`: simple per-user per-endpoint rate limit records.

### App Routes (key)
- `/` landing
- `/auth/login`, `/auth/callback` auth flows
- `/dashboard` quick actions
- `/profile/[username]` profile, tier badge, rating chart, match history
- `/leaderboard` 1v1/2v2 tabs
- `/lobby` create/join room, mode selection
- `/room/[code]` lobby room (presence, ready, team switch, chat, start)
- `/battle/[matchId]` arena (integrity guard + editor + live scoring)
- `/results/[matchId]` results, Elo delta, integrity log
- API: `/api/rooms/select-problems`, `/api/run`, `/api/submit`, `/api/integrity/log`, `/api/matches/finalize`, `/api/matches/forfeit`

### Realtime Strategy
- Supabase Realtime Presence: room/battle presence.
- Postgres Changes subscriptions: `room_participants`, `rooms`, `room_messages`, `matches`, `match_players`, `match_problem_results`, `submissions` (scoped).
- Broadcast channel (optional): lightweight UI events. DB remains source of truth.

### Integrity (ContestIntegrityGuard)
- Fullscreen required to interact with arena (Fullscreen API on `document.documentElement`).
- Events tracked: `FULLSCREEN_EXIT`, `TAB_HIDDEN`, `WINDOW_BLUR`, `CONTEXT_MENU`, `PASTE_ATTEMPT` (>100 chars).
- Events POSTed to `/api/integrity/log` (server inserts into `match_violations`, returns strike count).
- Strike count persisted in DB; refresh does not reset.
- Escalation: strikes 1-2 => warning toast + counter; strike 3 => auto forfeit/DQ via server.

### Elo (lib/elo.ts)
- Pure TypeScript, no side effects.
- Supports 1v1 and 2v2 (team average Elo vs opposing team average).
- K-factor: 40 for player's first 10 rated matches in that mode, else 24.
- Handles win/loss/draw and forfeit/DQ (treated as loss for offender, win for opponent).
- Returns per-player delta and new ratings; 2v2 applies same delta to teammates based on team-average expected score.

### Code Execution (Judge0)
- Server route maps language -> Judge0 language_id (env-configurable).
- `/api/run`: sample cases or custom stdin; no hidden cases; limited output.
- `/api/submit`: fetch hidden+sample cases server-side (service role), run sequentially/with limits, compute verdict, store submission, update match_problem_results/match_players, broadcast via DB updates.
- Time/memory limits enforced per problem; Judge0 timeouts handled gracefully.

## Security Notes
- `.env.example` documents all required secrets.
- Service role key used only in server runtime (route handlers/scripts), never `NEXT_PUBLIC_`.
- RLS enabled on all tables; policies scoped to authenticated users / room participants / match participants.
- Validation with Zod on all API inputs and seed data.

## Dev / Verification
- `npm run dev` — local dev
- `npm run build` — production build (Vercel target)
- `npm run lint` — lint
- `npx tsc --noEmit` — type check
- `npm run seed:problems` — validate and upsert `data/problems.json` (requires service role env)

## Phased Implementation
1. **Schema + Auth + Elo**: Supabase migration/SQL, auth wiring, profiles, Elo lib, base layout.
2. **Problem Bank + Seeder + Picker**: problem/test_case schema usage, Zod schemas, seed script, sample data, select-problems API.
3. **Lobby + Sprint Modes + Realtime**: rooms, participants, matchmaking config, room UI, realtime presence/subscriptions.
4. **Integrity Guard**: ContestIntegrityGuard component, violation logging API, strike persistence/escalation.
5. **Battle Arena + Judge0 + Finalization**: arena UI, run/submit APIs, scoring, finalize/forfeit, results page.

## Conventions
- Keep server-only secrets in `lib/supabase/admin.ts` (service role) and `lib/judge0.ts`.
- Use `lib/supabase/server.ts` for SSR/server components and `lib/supabase/client.ts` for browser.
- Shared types in `lib/types.ts`; Zod schemas in `lib/validators.ts`.
- Prefer small, explicit modules over large god-files.
- All user-facing timestamps displayed in local time; stored/compared in UTC.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
