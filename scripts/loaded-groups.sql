-- The groups a site holds, for --loaded in pipeline/build_seed.py and pipeline/build_national.py. Read only.
-- aws amplifygen3 db query --env production --file scripts/loaded-groups.sql --output json
-- Write the "g" value of each row to a text file, one per line.
select ein || '|' || coalesce(latest_period::text, '') || '|' || missing || '|' || coalesce(cancel_on::text, '') as g
  from public.org
 order by ein
