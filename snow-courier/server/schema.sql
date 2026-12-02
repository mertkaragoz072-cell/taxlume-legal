-- Snow Courier online boards (Supabase / Postgres).
-- Run once in the SQL editor of your project. Scores are only ever written by the `submit-score` edge function
-- (it re-plays the run to check the score); the game itself can only READ the public view.

create table if not exists public.scores (
  mode        text        not null check (mode in ('daily', 'endless')),
  day         text        not null,             -- "2026-12-24" for the daily challenge, "all" for the endless board
  player      text        not null check (char_length(player) between 8 and 64),
  name        text        not null check (char_length(name) between 1 and 14),
  score       integer     not null check (score between 0 and 5000000),
  distance    integer     not null check (distance between 0 and 2000000),
  log         jsonb       not null,              -- the replay: seed, commands, steps (see src/core/replay.ts)
  created_at  timestamptz not null default now(),
  primary key (mode, day, player)
);

create index if not exists scores_rank on public.scores (mode, day, score desc);

alter table public.scores enable row level security;
-- No policies on the table: neither the anon nor the authenticated role can read or write it directly.

-- What the game may read: names and numbers, never the replay log or the player id.
create or replace view public.scores_public as
  select mode, day, name, score, distance from public.scores;

grant select on public.scores_public to anon, authenticated;
