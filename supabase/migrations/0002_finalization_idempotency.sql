-- One rating-history row per user per match.
-- This protects finalization retries from creating duplicate rating history entries.
alter table public.rating_history
  drop constraint if exists rating_history_user_match_key;

alter table public.rating_history
  add constraint rating_history_user_match_key unique (user_id, match_id);
