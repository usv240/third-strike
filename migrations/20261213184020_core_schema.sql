-- core schema
-- Deny by default: every table enables row level security and grants nothing to
-- anon or authenticated. The site's server reads and writes through db-js, which
-- connects as the admin role. The browser has no path to the database.

create extension if not exists "pg_trgm" with schema extensions cascade;
create extension if not exists "unaccent" with schema extensions cascade;

-- unaccent() is stable, not immutable; this wrapper lets indexes and queries use it.
create function public.ts_unaccent(t text) returns text
  language sql immutable parallel safe strict
  as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, t) $$;

create table public.data_release (
  id int primary key,
  bmf_date date not null,
  epostcard_date date not null,
  revocation_date date not null,
  efile_date date,
  as_of date not null,
  built_at timestamptz not null,
  counts jsonb not null
);

create table public.org (
  ein int primary key,
  name text not null,                 -- legal name as the IRS lists it
  sort_name text,                     -- IRS sort name; for local units of a state or national group, the unit's own name
  display_name text not null,         -- sort_name when name is an umbrella name, else name
  city text,
  state char(2),
  zip5 char(5),
  group_exemption int,
  subsection smallint,
  ntee text,
  ruling_ym int,
  filing_req smallint,
  pf_filing_req smallint,
  acct_pd smallint,
  latest_period int,
  latest_source text,
  rule char(1),
  missing smallint not null default 0,
  status text not null,
  next_due date,
  file_by date,
  cancel_on date,
  extended_last_day date,             -- cancel_on plus six months for groups that can file Form 8868
  revoked_on date,
  reinstated_on date,
  income_band smallint,
  release_id int not null references public.data_release(id),
  search tsvector generated always as (
    to_tsvector('simple', public.ts_unaccent(
      coalesce(display_name, '') || ' ' || coalesce(name, '') || ' ' || coalesce(sort_name, '') || ' ' || coalesce(city, '')))
  ) stored
);
create index org_search_gin on public.org using gin (search);
create index org_display_trgm on public.org using gin (public.ts_unaccent(lower(display_name)) extensions.gin_trgm_ops);
create index org_state_status_fileby on public.org (state, status, file_by);
create index org_zip on public.org (zip5);
create index org_group on public.org (group_exemption);

create table public.revocation (
  ein int not null,
  revoked_on date not null,
  posted_on date,
  reinstated_on date,
  primary key (ein, revoked_on)
);

create table public.status_change (
  release_id int not null,
  ein int not null,
  old_status text,
  new_status text not null,
  primary key (release_id, ein)
);

create table public.zcta (
  zip5 char(5) primary key,
  state char(2),
  lat double precision,
  lon double precision,
  median_income int,
  income_band smallint
);

create table public.debate (
  id uuid primary key default gen_random_uuid(),
  ein int not null,
  release_id int not null,
  prompt_version text not null,
  facts jsonb not null,
  transcript jsonb not null,
  referee_raw_verdict text not null check (referee_raw_verdict in ('file_now', 'check_first')),
  verdict text not null check (verdict in ('file_now', 'check_first')),
  guard_reason text,
  check_first text not null,
  models jsonb not null,
  cost_usd numeric(8, 5) not null,
  facts_sha256 text not null,
  precomputed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (ein, facts_sha256, prompt_version)
);

create table public.fix_pack (
  id uuid primary key default gen_random_uuid(),
  ein int not null,
  release_id int not null,
  answers jsonb not null,
  handover_md text not null,
  sources jsonb not null,
  facts_sha256 text not null,
  cost_usd numeric(8, 5) not null,
  created_at timestamptz not null default now(),
  unique (ein, facts_sha256)
);

create table public.ai_call (
  id bigint generated always as identity primary key,
  feature text not null,
  model text not null,
  input_tokens int,
  output_tokens int,
  cost_usd numeric(8, 5),
  latency_ms int,
  ok boolean,
  created_at timestamptz not null default now()
);

create table public.api_key (
  id uuid primary key default gen_random_uuid(),
  prefix text not null unique,
  hash bytea not null,
  daily_limit int not null default 200,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create table public.api_usage (
  key_id uuid not null references public.api_key(id),
  day date not null,
  count int not null default 0,
  primary key (key_id, day)
);

create table public.visitor_usage (
  visitor_hash bytea not null,
  day date not null,
  feature text not null,
  count int not null default 0,
  primary key (visitor_hash, day, feature)
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  ein int not null,
  kind text not null check (kind in ('already_filed', 'different_name', 'closed', 'other')),
  message varchar(280),
  created_at timestamptz not null default now(),
  status text not null default 'new'
);

create table public.opt_out (
  ein int primary key,
  created_at timestamptz not null default now()
);

create table public.heartbeat (
  id bigint generated always as identity primary key,
  source text not null,
  ok boolean not null,
  latency_ms int,
  created_at timestamptz not null default now()
);

-- Row level security on every table, with no policies and no grants:
-- the Data API and the publishable key reach nothing.
alter table public.data_release enable row level security;
alter table public.org enable row level security;
alter table public.revocation enable row level security;
alter table public.status_change enable row level security;
alter table public.zcta enable row level security;
alter table public.debate enable row level security;
alter table public.fix_pack enable row level security;
alter table public.ai_call enable row level security;
alter table public.api_key enable row level security;
alter table public.api_usage enable row level security;
alter table public.visitor_usage enable row level security;
alter table public.feedback enable row level security;
alter table public.opt_out enable row level security;
alter table public.heartbeat enable row level security;
