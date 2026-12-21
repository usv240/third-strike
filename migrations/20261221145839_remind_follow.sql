-- Reminders follow the IRS file: once per loaded IRS file, the site matches every group's email reminders to the
-- newest dates. One row per file says when that ran and what it changed, so the work happens once however often it
-- is asked for, and the status page can show it. Deny by default like every table: row level security on, no
-- policy, no grant; the site's server is the only way in.
create table public.remind_follow (
  as_of date primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  groups int not null default 0,
  kept int not null default 0,
  removed int not null default 0,
  added int not null default 0,
  notes int not null default 0,
  failed int not null default 0
);
alter table public.remind_follow enable row level security;
