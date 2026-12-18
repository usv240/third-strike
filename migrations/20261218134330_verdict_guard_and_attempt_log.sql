-- verdict guard and attempt log
--
-- The measured rule moves into the database. From here on, a stored second opinion
-- carries only the verdict the rule gives for that group's IRS record. The site's
-- own connection is held to it as well: changing the rule takes a new migration in
-- the public repo.

-- The rule, in two lines. "Check first" when the group files the longer 990 or 990-EZ,
-- or when a due date passed after the IRS file date. "File now" for every other group.
create function public.rule_verdict(p_ein int) returns text
  language sql stable
  set search_path = ''
  as $$
    select case when o.filing_req = 1 or o.status = 'two_recent' then 'check_first' else 'file_now' end
      from public.org o
     where o.ein = p_ein
  $$;

create function public.debate_guard() returns trigger
  language plpgsql
  set search_path = ''
  as $$
  declare
    rule text := public.rule_verdict(new.ein);
  begin
    if rule is null then
      raise exception 'verdict guard: group % is outside the IRS files, so it holds no stored verdict', new.ein
        using errcode = 'check_violation', constraint = 'debate_verdict_matches_rule';
    end if;
    if new.verdict is distinct from rule then
      raise exception 'verdict guard: the measured rule gives "%" for group %, so "%" was kept out', rule, new.ein, new.verdict
        using errcode = 'check_violation', constraint = 'debate_verdict_matches_rule';
    end if;
    if new.transcript ->> 'verdict' is distinct from rule then
      raise exception 'verdict guard: the measured rule gives "%" for group %, so a transcript saying "%" was kept out',
        rule, new.ein, new.transcript ->> 'verdict'
        using errcode = 'check_violation', constraint = 'debate_verdict_matches_rule';
    end if;
    return new;
  end
  $$;

create trigger debate_guard
  before insert or update on public.debate
  for each row execute function public.debate_guard();

-- Every try at changing an answer, from the "Try to change the answer" page and the
-- roles check, lands here. Rows are kept as written: updates, deletes and truncates
-- are turned away by the trigger below.
create table public.tamper_attempt (
  id bigint generated always as identity primary key,
  attack text not null check (attack in ('ask_ai', 'own_words', 'overwrite', 'invent', 'public_key', 'erase_log')),
  ein int not null,
  rule_verdict text not null check (rule_verdict in ('file_now', 'check_first')),
  tried text,                                  -- the value the try asked the database to keep
  ai_said text,                                -- the referee's own answer, for the two AI tries
  held_by text not null check (held_by in ('ai_kept_to_facts', 'rule_trigger', 'value_check', 'grants', 'append_only')),
  sqlstate text,                               -- the Postgres or Data API code that came back
  answer_after text not null,                  -- the stored verdict read back after the try
  changed boolean generated always as (answer_after is distinct from rule_verdict) stored,
  source text not null default 'page' check (source in ('page', 'check')),
  created_at timestamptz not null default now()
);
create index tamper_attempt_created on public.tamper_attempt (created_at desc);

create function public.keep_as_written() returns trigger
  language plpgsql
  set search_path = ''
  as $$
  begin
    raise exception 'kept as written: rows in % stay as they were stored, so this % was turned away', tg_table_name, lower(tg_op)
      using errcode = 'insufficient_privilege';
  end
  $$;

create trigger tamper_attempt_keep
  before update or delete on public.tamper_attempt
  for each statement execute function public.keep_as_written();
create trigger tamper_attempt_keep_all
  before truncate on public.tamper_attempt
  for each statement execute function public.keep_as_written();

-- Same stance as every other table: row level security on, with no policy and no grant,
-- so the Data API and the publishable key reach nothing here.
alter table public.tamper_attempt enable row level security;

revoke all on function public.rule_verdict(int) from public, anon, authenticated;
revoke all on function public.debate_guard() from public, anon, authenticated;
revoke all on function public.keep_as_written() from public, anon, authenticated;
