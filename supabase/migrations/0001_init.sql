-- DSA Arena initial schema
-- Run in Supabase SQL editor or via supabase db push.

create extension if not exists "pgcrypto";

-- =========================
-- Enums
-- =========================
do $$ begin
  create type public.difficulty as enum ('EASY', 'MEDIUM', 'HARD');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.language as enum ('java', 'cpp', 'python');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.room_mode as enum ('SPRINT_15', 'SPRINT_30', 'SPRINT_45', 'CUSTOM');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.room_status as enum ('OPEN', 'STARTING', 'IN_MATCH', 'CLOSED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.match_status as enum ('PENDING', 'ACTIVE', 'FINALIZED', 'CANCELLED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.team_side as enum ('ALPHA', 'BETA');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.match_result as enum ('WIN', 'LOSS', 'DRAW', 'DQ');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.violation_type as enum ('FULLSCREEN_EXIT', 'TAB_HIDDEN', 'WINDOW_BLUR', 'CONTEXT_MENU', 'PASTE_ATTEMPT');
exception when duplicate_object then null; end $$;

-- =========================
-- Profiles
-- =========================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text,
  avatar_url text,
  bio text not null default '',
  preferred_language public.language not null default 'python',
  github_handle text,
  leetcode_handle text,
  codeforces_handle text,
  rating_1v1 int not null default 1200,
  rating_2v2 int not null default 1200,
  matches_played_1v1 int not null default 0,
  matches_played_2v2 int not null default 0,
  wins_1v1 int not null default 0,
  wins_2v2 int not null default 0,
  losses_1v1 int not null default 0,
  losses_2v2 int not null default 0,
  draws_1v1 int not null default 0,
  draws_2v2 int not null default 0,
  win_streak int not null default 0,
  best_streak int not null default 0,
  total_problems_solved int not null default 0,
  fastest_solve_ms int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_len check (char_length(username) between 3 and 24),
  constraint username_chars check (username ~ '^[a-zA-Z0-9_]+$')
);

create index if not exists profiles_username_idx on public.profiles (lower(username));
create index if not exists profiles_rating_1v1_idx on public.profiles (rating_1v1 desc);
create index if not exists profiles_rating_2v2_idx on public.profiles (rating_2v2 desc);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_name text;
  final_name text;
  suffix int := 0;
begin
  base_name := coalesce(
    nullif(regexp_replace(lower(coalesce(new.raw_user_meta_data ->> 'user_name', new.raw_user_meta_data ->> 'preferred_username', split_part(new.email, '@', 1))), '[^a-z0-9_]', '_', 'g'), ''),
    'user'
  );
  base_name := left(base_name, 20);
  final_name := base_name;
  while exists (select 1 from public.profiles p where lower(p.username) = lower(final_name)) loop
    suffix := suffix + 1;
    final_name := left(base_name, 16) || '_' || suffix::text;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    final_name,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', final_name),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute procedure public.touch_updated_at();

-- =========================
-- Problems & Test Cases
-- =========================
create table if not exists public.problems (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  difficulty public.difficulty not null,
  topics text[] not null default '{}',
  statement_markdown text not null,
  constraints_markdown text not null default '',
  starter_code jsonb not null default '{}'::jsonb, -- {java, cpp, python}
  time_limit_ms int not null default 2000,
  memory_limit_mb int not null default 256,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists problems_difficulty_idx on public.problems (difficulty);
create index if not exists problems_active_idx on public.problems (is_active);
create index if not exists problems_topics_idx on public.problems using gin (topics);

create table if not exists public.test_cases (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  input text not null,
  expected_output text not null,
  is_hidden boolean not null default true,
  ordinal int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists test_cases_problem_idx on public.test_cases (problem_id, is_hidden, ordinal);

-- =========================
-- Rooms & Lobby
-- =========================
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  mode public.room_mode not null,
  status public.room_status not null default 'OPEN',
  is_team_mode boolean not null default false, -- 2v2 when true
  difficulty_mode text not null default 'MIXED', -- EASY|MEDIUM|HARD|MIXED
  duration_minutes int not null default 15,
  problem_count int not null default 1,
  topics text[] not null default '{}',
  max_players int not null default 2,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  constraint room_code_len check (char_length(code) = 6)
);

create index if not exists rooms_code_idx on public.rooms (code);
create index if not exists rooms_status_idx on public.rooms (status);

create table if not exists public.room_participants (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team public.team_side not null default 'ALPHA',
  is_ready boolean not null default false,
  is_creator boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists room_participants_user_idx on public.room_participants (user_id);

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  constraint room_message_len check (char_length(message) between 1 and 500)
);

create index if not exists room_messages_room_idx on public.room_messages (room_id, created_at);

-- =========================
-- Matches & Battle
-- =========================
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  mode public.room_mode not null,
  is_team_mode boolean not null default false,
  status public.match_status not null default 'PENDING',
  problem_ids uuid[] not null default '{}',
  duration_minutes int not null default 15,
  started_at timestamptz,
  ends_at timestamptz,
  winner_team public.team_side,
  winner_user_id uuid references public.profiles(id),
  is_draw boolean not null default false,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists matches_room_idx on public.matches (room_id);
create index if not exists matches_status_idx on public.matches (status);

create table if not exists public.match_players (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team public.team_side not null default 'ALPHA',
  rating_before int not null,
  rating_after int,
  rating_delta int,
  result public.match_result,
  solved_count int not null default 0,
  penalty_ms bigint not null default 0,
  last_solve_at timestamptz,
  is_dq boolean not null default false,
  forfeited_at timestamptz,
  primary key (match_id, user_id)
);

create index if not exists match_players_user_idx on public.match_players (user_id);

-- Per problem per team result (team credit in 2v2; in 1v1 team == player side)
create table if not exists public.match_problem_results (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  problem_id uuid not null references public.problems(id) on delete cascade,
  team public.team_side not null,
  solved_by_user_id uuid references public.profiles(id),
  solved_at timestamptz,
  attempts int not null default 0,
  wrong_attempts int not null default 0,
  penalty_ms bigint not null default 0,
  unique (match_id, problem_id, team)
);

create index if not exists match_problem_results_match_idx on public.match_problem_results (match_id);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  problem_id uuid not null references public.problems(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  language public.language not null,
  source_code text not null,
  verdict text not null, -- ACCEPTED, WRONG_ANSWER, TLE, RE, CE, etc.
  passed_count int not null default 0,
  total_count int not null default 0,
  runtime_ms int,
  memory_kb int,
  stderr text,
  created_at timestamptz not null default now()
);

create index if not exists submissions_match_idx on public.submissions (match_id, created_at desc);
create index if not exists submissions_user_idx on public.submissions (user_id, created_at desc);

create table if not exists public.match_violations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type public.violation_type not null,
  metadata jsonb not null default '{}'::jsonb,
  strike_number int,
  created_at timestamptz not null default now()
);

create index if not exists match_violations_match_user_idx on public.match_violations (match_id, user_id, created_at);

create table if not exists public.rating_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  mode text not null check (mode in ('1v1', '2v2')),
  rating_before int not null,
  rating_after int not null,
  delta int not null,
  created_at timestamptz not null default now()
);

create index if not exists rating_history_user_idx on public.rating_history (user_id, created_at desc);

-- =========================
-- Rate limiting
-- =========================
create table if not exists public.api_rate_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  window_start timestamptz not null default now(),
  hit_count int not null default 1,
  primary key (user_id, endpoint)
);

-- =========================
-- RLS
-- =========================
alter table public.profiles enable row level security;
alter table public.problems enable row level security;
alter table public.test_cases enable row level security;
alter table public.rooms enable row level security;
alter table public.room_participants enable row level security;
alter table public.room_messages enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_problem_results enable row level security;
alter table public.submissions enable row level security;
alter table public.match_violations enable row level security;
alter table public.rating_history enable row level security;
alter table public.api_rate_limits enable row level security;

-- profiles
drop policy if exists "profiles are viewable by everyone" on public.profiles;
create policy "profiles are viewable by everyone" on public.profiles
  for select using (true);

drop policy if exists "users can insert own profile" on public.profiles;
create policy "users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "users can update own profile safe fields" on public.profiles;
create policy "users can update own profile safe fields" on public.profiles
  for update using (auth.uid() = id)
  with check (
    auth.uid() = id
    and rating_1v1 = (select p.rating_1v1 from public.profiles p where p.id = auth.uid())
    and rating_2v2 = (select p.rating_2v2 from public.profiles p where p.id = auth.uid())
    and matches_played_1v1 = (select p.matches_played_1v1 from public.profiles p where p.id = auth.uid())
    and matches_played_2v2 = (select p.matches_played_2v2 from public.profiles p where p.id = auth.uid())
    and wins_1v1 = (select p.wins_1v1 from public.profiles p where p.id = auth.uid())
    and wins_2v2 = (select p.wins_2v2 from public.profiles p where p.id = auth.uid())
    and losses_1v1 = (select p.losses_1v1 from public.profiles p where p.id = auth.uid())
    and losses_2v2 = (select p.losses_2v2 from public.profiles p where p.id = auth.uid())
    and draws_1v1 = (select p.draws_1v1 from public.profiles p where p.id = auth.uid())
    and draws_2v2 = (select p.draws_2v2 from public.profiles p where p.id = auth.uid())
    and win_streak = (select p.win_streak from public.profiles p where p.id = auth.uid())
    and best_streak = (select p.best_streak from public.profiles p where p.id = auth.uid())
    and total_problems_solved = (select p.total_problems_solved from public.profiles p where p.id = auth.uid())
    and coalesce(fastest_solve_ms, -1) = coalesce((select p.fastest_solve_ms from public.profiles p where p.id = auth.uid()), -1)
  );

-- problems: readable by all (including anon) for active problems
drop policy if exists "active problems are viewable" on public.problems;
create policy "active problems are viewable" on public.problems
  for select using (is_active = true);

-- test_cases: ONLY non-hidden visible to clients. Hidden cases are never selectable by anon/authenticated.
drop policy if exists "only sample test cases are viewable" on public.test_cases;
create policy "only sample test cases are viewable" on public.test_cases
  for select using (is_hidden = false);

-- rooms
drop policy if exists "rooms are viewable by authenticated users" on public.rooms;
create policy "rooms are viewable by authenticated users" on public.rooms
  for select to authenticated using (true);

drop policy if exists "authenticated users can create rooms" on public.rooms;
create policy "authenticated users can create rooms" on public.rooms
  for insert to authenticated with check (creator_id = auth.uid());

drop policy if exists "creator can update room" on public.rooms;
create policy "creator can update room" on public.rooms
  for update to authenticated using (creator_id = auth.uid()) with check (creator_id = auth.uid());

-- room_participants
drop policy if exists "room participants are viewable" on public.room_participants;
create policy "room participants are viewable" on public.room_participants
  for select to authenticated using (true);

drop policy if exists "users can join rooms" on public.room_participants;
create policy "users can join rooms" on public.room_participants
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "users can update own participant row" on public.room_participants;
create policy "users can update own participant row" on public.room_participants
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "users can leave rooms" on public.room_participants;
create policy "users can leave rooms" on public.room_participants
  for delete to authenticated using (user_id = auth.uid());

-- room_messages
drop policy if exists "room messages viewable by authenticated" on public.room_messages;
create policy "room messages viewable by authenticated" on public.room_messages
  for select to authenticated using (true);

drop policy if exists "participants can send room messages" on public.room_messages;
create policy "participants can send room messages" on public.room_messages
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.room_participants rp
      where rp.room_id = room_messages.room_id and rp.user_id = auth.uid()
    )
  );

-- matches
drop policy if exists "matches viewable by authenticated" on public.matches;
create policy "matches viewable by authenticated" on public.matches
  for select to authenticated using (true);

-- match_players
drop policy if exists "match players viewable by authenticated" on public.match_players;
create policy "match players viewable by authenticated" on public.match_players
  for select to authenticated using (true);

-- match_problem_results
drop policy if exists "match problem results viewable by authenticated" on public.match_problem_results;
create policy "match problem results viewable by authenticated" on public.match_problem_results
  for select to authenticated using (true);

-- submissions: participants can view submissions for their match; insert own only
drop policy if exists "match submissions viewable by participants" on public.submissions;
create policy "match submissions viewable by participants" on public.submissions
  for select to authenticated using (
    exists (
      select 1 from public.match_players mp
      where mp.match_id = submissions.match_id and mp.user_id = auth.uid()
    )
  );

drop policy if exists "users can insert own submissions" on public.submissions;
create policy "users can insert own submissions" on public.submissions
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.match_players mp
      where mp.match_id = submissions.match_id and mp.user_id = auth.uid()
    )
  );

-- match_violations: users can view their own / match participants can view match violations; inserts happen server-side via service role
drop policy if exists "match violations viewable by match participants" on public.match_violations;
create policy "match violations viewable by match participants" on public.match_violations
  for select to authenticated using (
    exists (
      select 1 from public.match_players mp
      where mp.match_id = match_violations.match_id and mp.user_id = auth.uid()
    )
  );

-- rating_history
drop policy if exists "rating history viewable by everyone" on public.rating_history;
create policy "rating history viewable by everyone" on public.rating_history
  for select using (true);

-- api_rate_limits: no client access (service role only)
-- (RLS enabled, no policies)

-- =========================
-- Realtime publication
-- =========================
-- Add tables to supabase realtime publication (ignore errors if already added)
do $$ begin
  alter publication supabase_realtime add table public.rooms;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.room_participants;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.room_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.match_players;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.match_problem_results;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.submissions;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- Grants for anon/authenticated/service_role
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select on public.problems to anon, authenticated;
grant select on public.test_cases to anon, authenticated;
grant select, insert, update on public.rooms to authenticated;
grant select, insert, update, delete on public.room_participants to authenticated;
grant select, insert on public.room_messages to authenticated;
grant select on public.matches to authenticated;
grant select on public.match_players to authenticated;
grant select on public.match_problem_results to authenticated;
grant select, insert on public.submissions to authenticated;
grant select on public.match_violations to authenticated;
grant select on public.rating_history to anon, authenticated;
