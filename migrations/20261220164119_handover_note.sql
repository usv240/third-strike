-- "A note for the next treasurer": one stored note per group, fact sheet and prompt version, so a second visitor
-- reads the same note at no cost. Deny by default like every table: row level security on, no policy, no grant;
-- the site's server is the only way in.
create table public.handover (
  ein int not null,
  facts_sha256 text not null,
  version text not null,
  note jsonb not null,
  by text not null check (by in ('ai', 'code')),
  cost_usd numeric(8, 5) not null,
  created_at timestamptz not null default now(),
  primary key (ein, facts_sha256, version)
);
alter table public.handover enable row level security;
