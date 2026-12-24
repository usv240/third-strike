-- The close-spelling search compared ts_unaccent(lower(display_name)) with what the visitor typed. That wrapper has a
-- fixed search_path, so Postgres runs it once for every candidate row: about 30 microseconds a row, and a four-word
-- name has about 20,000 candidates across the country (0.8 seconds measured on December 24, 2026). The folded name is
-- now stored once per row, so the search, the list matcher and the county lookup read a column. Both columns are
-- generated, so every load keeps them right without naming them.

alter table public.org
  add column fold text generated always as (public.ts_unaccent(lower(display_name))) stored;
alter table public.cancelled_group
  add column fold text generated always as (public.ts_unaccent(lower(display_name))) stored;

create index org_fold_trgm on public.org using gin (fold extensions.gin_trgm_ops);
create index cancelled_group_fold_trgm on public.cancelled_group using gin (fold extensions.gin_trgm_ops);
