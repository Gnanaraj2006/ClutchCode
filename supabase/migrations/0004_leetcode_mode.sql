-- Hybrid LeetCode-link mode: judged on LeetCode, scored in DSA Arena.

alter table public.problems
  add column if not exists leetcode_slug text,
  add column if not exists leetcode_url text;

create unique index if not exists problems_leetcode_slug_idx
  on public.problems (leetcode_slug)
  where leetcode_slug is not null;

alter table public.rooms
  add column if not exists judge_mode text not null default 'JUDGE0';
alter table public.rooms
  drop constraint if exists rooms_judge_mode_check;
alter table public.rooms
  add constraint rooms_judge_mode_check check (judge_mode in ('JUDGE0', 'LEETCODE'));

alter table public.matches
  add column if not exists judge_mode text not null default 'JUDGE0';
alter table public.matches
  drop constraint if exists matches_judge_mode_check;
alter table public.matches
  add constraint matches_judge_mode_check check (judge_mode in ('JUDGE0', 'LEETCODE'));

alter table public.match_problem_results
  add column if not exists verification_method text,
  add column if not exists leetcode_submission_id text;
