-- The deploy's security lint asked for a fixed search_path on ts_unaccent. Its body already
-- names every object by schema (extensions.unaccent), so an empty search_path changes nothing it resolves.
alter function public.ts_unaccent(text) set search_path = '';
