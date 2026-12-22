-- Which states are loaded and how much of each, the signed result cards, and the weekly IRS watch reports.
-- Like every table here: row level security on, no policies, no grants. The Next.js server is the only reader.

create table public.state_load (
  state char(2) primary key,
  scope text not null check (scope in ('full', 'part')), -- full: every group in the IRS file; part: the groups build_national.py keeps
  groups int not null check (groups >= 0),
  in_irs_file int not null check (in_irs_file >= groups),
  as_of date not null,
  loaded_at timestamptz not null default now()
);
alter table public.state_load enable row level security;

-- One row per distinct card. The payload is the exact text that was signed, so anyone can rebuild the digest.
create table public.signed_card (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  ein int not null,
  payload text not null,
  signature text not null,
  key_id text not null,
  signed_at timestamptz not null default now()
);
alter table public.signed_card enable row level security;
create index signed_card_ein on public.signed_card (ein, signed_at desc);

-- Written by the weekly watch on AWS (EventBridge Scheduler and a Lambda function), signed with the same key.
create table public.irs_watch_run (
  checked_at timestamptz primary key,
  report text not null check (report::jsonb ? 'files'), -- the exact text that was signed
  signature text not null,
  received_at timestamptz not null default now()
);
alter table public.irs_watch_run enable row level security;

-- Cards and watch reports are kept as written: no update, no delete.
create or replace function public.keep_as_signed() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'signed records are kept as written' using errcode = '42501';
end;
$$;
create trigger signed_card_keep before update or delete on public.signed_card for each row execute function public.keep_as_signed();
create trigger irs_watch_run_keep before update or delete on public.irs_watch_run for each row execute function public.keep_as_signed();
