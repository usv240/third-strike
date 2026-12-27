-- Figures that only change when an IRS file loads, worked out once and kept.
-- The counts on the home page, the proof page and /api/v1/stats, and the row checksum on /status, each read every row.
-- Under load Amplify runs many copies of the server code, each with its own memory, so each copy used to work the
-- same figure out again: in the seven days to December 25, 2026 the checksum ran 88 times at an average of 2.9 seconds,
-- the cancelled count 93 times at 1.4 seconds and the two-years-missing count 92 times at 1.4 seconds (CloudWatch
-- logs, production). With this table the first copy stores the figure and every other copy reads one row by its key.
--
-- release is the id and build time of the public.data_release row the figure was worked out from. A reader asks for
-- the row that matches the latest release, so a figure from an older file is never shown as the current one.
-- Deny by default like every table: row level security on, no policy, no grant; the site's server is the only way in.

create table public.release_fact (
  key text primary key check (length(key) <= 120),
  release text not null check (length(release) <= 80),
  value jsonb not null,
  computed_at timestamptz not null default now()
);
alter table public.release_fact enable row level security;
