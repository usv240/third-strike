-- cancelled groups and records to check
--
-- Four changes to the rule the date guard holds, found by an outside audit on December 24, 2026. The rule
-- changes here and in pipeline/rules.py together, and this migration moves every row the change touches.
-- The trigger checks each moved row against the new rule as it is written.
--
-- 1. A group in the IRS master file never reads as cancelled. That file holds only groups the IRS treats
--    as exempt. Twelve groups that were on the IRS list of cancelled groups and still in the master file
--    were looked up on the IRS search on December 24, 2026: all twelve were on the IRS list of groups
--    eligible for deductible gifts. So:
--      - an approval month in the master file later than the cancellation is an approval after it, and the
--        count of three years starts again with that month (Rule R, as for a dated reinstatement);
--      - a cancellation with no reinstatement date, no later form and no later approval month is a record
--        to check: the two IRS lists disagree and nothing in them dates a new count.
--
-- 2. Groups the IRS has cancelled that have left the master file get a table of their own,
--    public.cancelled_group, loaded from the IRS list of cancelled groups. The last day to ask for
--    backdating inside 15 months counts from the later of the cancellation and the day the IRS posted it
--    (Rev. Proc. 2014-11, sections 4.01 and 5.01), and the table works that day out itself.
--
-- 3. A group that must file, with no form on record and no approval month, has no date to count from. It
--    is a record to check. Until now it read as a new group in good standing.
--
-- 4. The extended day for the third form (Form 8868, six more months) moves to the next business day,
--    like every other day to file by. The guard now checks that day and the rule letter too.

-- ---------------------------------------------------------------- cancelled groups

create table public.cancelled_group (
  ein int primary key,
  name text not null,                 -- name as the IRS list of cancelled groups gives it
  display_name text not null,
  city text,
  state char(2),
  zip5 char(5),
  subsection smallint,
  revoked_on date not null,           -- the day the exemption ended
  posted_on date,                     -- the day the IRS posted the group on its list
  times_cancelled smallint not null default 1 check (times_cancelled >= 1),
  -- The last day to ask for backdating inside 15 months.
  window_end date generated always as (
    (greatest(revoked_on, coalesce(posted_on, revoked_on)) + interval '15 months')::date
  ) stored,
  built_on date not null,
  release_id int not null references public.data_release(id),
  search tsvector generated always as (
    to_tsvector('simple', public.ts_unaccent(
      coalesce(display_name, '') || ' ' || coalesce(name, '') || ' ' || coalesce(city, '')))
  ) stored
);
create index cancelled_group_search_gin on public.cancelled_group using gin (search);
create index cancelled_group_display_trgm on public.cancelled_group
  using gin (public.ts_unaccent(lower(display_name)) extensions.gin_trgm_ops);
create index cancelled_group_zip on public.cancelled_group (zip5);
alter table public.cancelled_group enable row level security;

-- One group, one answer: a group in the master file is read from public.org, so it has no row here.
create function public.cancelled_group_guard() returns trigger
  language plpgsql
  set search_path = ''
  as $$
  begin
    if exists (select 1 from public.org o where o.ein = new.ein) then
      raise exception 'cancelled guard: group % is in the IRS master file, so it is not held as cancelled. The row was kept out', new.ein
        using errcode = 'check_violation', constraint = 'cancelled_group_left_master_file';
    end if;
    return new;
  end
  $$;

create trigger cancelled_group_guard
  before insert or update on public.cancelled_group
  for each row execute function public.cancelled_group_guard();

-- ---------------------------------------------------------------- the rule

-- Works the card's own answer out again from the group's IRS record and says what differs.
create or replace function public.org_date_fault(o public.org, as_of date, built date) returns text
  language plpgsql stable
  set search_path = ''
  as $$
  declare
    must boolean := coalesce(o.filing_req in (1, 2), false) or coalesce(o.pf_filing_req <> 0, false);
    can_extend boolean := coalesce(o.filing_req = 1, false) or coalesce(o.pf_filing_req <> 0, false);
    dues date[];
    n int;
    want_rule text;
    want_status text;
    want_ext date;
  begin
    -- Every row of this table is a group in the IRS master file.
    if o.status in ('revoked', 'revoked_window') then
      return 'a group in the IRS master file does not read as cancelled; a cancelled group that has left that file is held in public.cancelled_group';
    end if;
    -- A cancellation on the IRS list with nothing in the record after it: a record to check, with no dates.
    if o.revoked_on is not null then
      if o.ruling_ym is not null
         and o.ruling_ym > extract(year from o.revoked_on)::int * 100 + extract(month from o.revoked_on)::int then
        return format('the approval month %s is later than the cancellation of %s, so the count of three years starts again with it', o.ruling_ym, o.revoked_on);
      end if;
      if o.latest_period is not null and public.due_date(o.latest_period / 100, o.latest_period % 100) > o.revoked_on then
        return format('a form for the tax period %s is on record after the cancellation of %s, so the group is counted from its forms', o.latest_period, o.revoked_on);
      end if;
      if o.status <> 'unclear' or o.missing <> 3 or o.rule is not null or o.reinstated_on is not null or o.next_due is not null
         or o.file_by is not null or o.cancel_on is not null or o.extended_last_day is not null then
        return 'a cancellation on the IRS list with nothing after it is a record to check, with three years missing and no dates of its own';
      end if;
      return null;
    end if;
    if not must then
      if o.status <> 'not_required' or o.missing <> 0 or o.file_by is not null then
        return 'a group with no yearly form to file carries no missing years and no file-by date';
      end if;
      return null;
    end if;
    dues := public.due_dates(o.latest_period, o.ruling_ym, o.acct_pd, o.reinstated_on);
    if dues is null then
      if o.status <> 'unclear' or o.missing <> 0 or o.rule is not null or o.next_due is not null or o.file_by is not null
         or o.cancel_on is not null or o.extended_last_day is not null then
        return 'the IRS record holds no form and no approval month, so there is no date to count from: a record to check, with no dates';
      end if;
      return null;
    end if;
    want_rule := case when public.restart_year(o.reinstated_on, o.ruling_ym, o.acct_pd, o.latest_period) is not null then 'R'
                      when o.latest_period is not null then 'A'
                      else 'B' end;
    if o.rule is distinct from want_rule then
      return format('the IRS record puts this group on Rule %s and the row says %s', want_rule, coalesce(o.rule::text, 'none'));
    end if;
    n := (select count(*) from unnest(dues) x where x <= as_of);
    if o.missing is distinct from n then
      return format('the IRS record gives %s years missing and the row says %s', n, o.missing);
    end if;
    if o.cancel_on is distinct from dues[3] then
      return format('the rule gives %s as the day a third missed year cancels the exemption and the row says %s', dues[3], coalesce(o.cancel_on::text, 'none'));
    end if;
    want_ext := case when can_extend then public.business_day_on_or_after((dues[3] + interval '6 months')::date) end;
    if o.extended_last_day is distinct from want_ext then
      return format('the rule gives %s as the extended day for the third form and the row says %s',
                    coalesce(want_ext::text, 'none'), coalesce(o.extended_last_day::text, 'none'));
    end if;
    want_status := case n when 0 then case when o.reinstated_on is not null then 'reinstated'
                                           when want_rule = 'B' then 'new'
                                           else 'clear' end
                          when 1 then 'one'
                          when 2 then null
                          else case when as_of - dues[3] <= 365 then 'three_pending' else 'unclear' end end;
    if (n = 2 and o.status not in ('two', 'two_recent')) or (n <> 2 and o.status is distinct from want_status) then
      if n = 3 then
        return format('a third due date of %s goes with the status "%s", and the row says "%s"', dues[3], want_status, o.status);
      end if;
      return format('%s years missing does not go with the status "%s"', n, o.status);
    end if;
    if n = 3 then
      if o.file_by is not null or o.next_due is not null then
        return 'every due date has passed, so the row carries no file-by date';
      end if;
      return null;
    end if;
    -- The next due date is the first one after the IRS file date that had yet to pass on the build day.
    if o.next_due is null then
      if exists (select 1 from unnest(dues) x where x > as_of and x > built + 1) then
        return 'a due date is still ahead, so the row needs its file-by date';
      end if;
      if o.file_by is not null then
        return 'a row with no next due date carries no file-by date';
      end if;
      if n = 2 and o.status <> 'two_recent' then
        return 'two years missing with the third due date just passed goes with the status "two_recent"';
      end if;
      return null;
    end if;
    if o.status = 'two_recent' then
      return 'the status "two_recent" goes with a third due date that has passed, and this row still has one ahead';
    end if;
    if not (o.next_due = any (dues)) or o.next_due <= as_of or o.next_due < built - 1
       or exists (select 1 from unnest(dues) x where x > as_of and x < o.next_due and x > built + 1) then
      return format('the next due date %s is not the one the rule gives', o.next_due);
    end if;
    if o.file_by is distinct from public.business_day_on_or_after(o.next_due) then
      return format('the rule gives %s as the day to file by and the row says %s', public.business_day_on_or_after(o.next_due), coalesce(o.file_by::text, 'none'));
    end if;
    return null;
  end
  $$;

-- ---------------------------------------------------------------- the rows the change touches

-- Every row the new rule reads differently is worked out again from its own IRS record, in one statement, so
-- the trigger checks each row once with every column in place. A cancellation the record has since answered
-- (a later approval month or a later form) becomes the start of a new count; one with nothing after it
-- becomes a record to check. The rows are picked with plain column tests: a cancellation on the row, a new
-- group with no dates, an extended day on a weekend or holiday (that day is always the 15th, and the only
-- federal holidays that can fall on a 15th are in January and February), or a rule letter or an "all good"
-- status that differs from the one the record gives.
with src as (
  select o.ein, r.as_of, r.built_at::date as built,
         coalesce(o.filing_req in (1, 2), false) or coalesce(o.pf_filing_req <> 0, false) as must,
         coalesce(o.filing_req = 1, false) or coalesce(o.pf_filing_req <> 0, false) as can_extend,
         o.latest_period, o.ruling_ym, o.acct_pd,
         o.revoked_on is not null
           and not (coalesce(o.ruling_ym > extract(year from o.revoked_on)::int * 100 + extract(month from o.revoked_on)::int, false)
                    or coalesce(public.due_date(o.latest_period / 100, o.latest_period % 100) > o.revoked_on, false)) as open_cancel,
         o.revoked_on as rv,
         coalesce(o.reinstated_on, o.revoked_on) as reinst
    from public.org o
    join public.data_release r on r.id = o.release_id
    cross join lateral (
      select case when o.cancel_on is null then null
                  when public.restart_year(o.reinstated_on, o.ruling_ym, o.acct_pd, o.latest_period) is not null then 'R'
                  when o.latest_period is not null then 'A'
                  else 'B' end as rule) w
   where o.status in ('revoked', 'revoked_window')
      or o.revoked_on is not null
      or (o.status = 'new' and o.cancel_on is null)
      or (o.extended_last_day is not null
          and (extract(isodow from o.extended_last_day) >= 6
               or (extract(month from o.extended_last_day) in (1, 2) and public.is_federal_holiday(o.extended_last_day))))
      or (o.cancel_on is not null and o.rule is distinct from w.rule)
      or (o.cancel_on is not null and o.missing = 0
          and o.status is distinct from case when o.reinstated_on is not null then 'reinstated'
                                             when w.rule = 'B' then 'new'
                                             else 'clear' end)
), dated as (
  select s.*,
         case when s.open_cancel or not s.must then null
              else public.due_dates(s.latest_period, s.ruling_ym, s.acct_pd, s.reinst) end as dues,
         public.restart_year(s.reinst, s.ruling_ym, s.acct_pd, s.latest_period) as restart
    from src s
), counted as (
  select d.*,
         (select count(*) from unnest(d.dues) x where x <= d.as_of)::int as n,
         (select min(x) from unnest(d.dues) x where x > d.as_of and x > d.built) as ahead,
         exists (select 1 from unnest(d.dues) x where x > d.as_of and x <= d.built) as passed
    from dated d
)
update public.org o set
  rule = case when c.dues is null then null
              when c.restart is not null then 'R'
              when c.latest_period is not null then 'A'
              else 'B' end,
  missing = case when c.open_cancel then 3 when c.dues is null then 0 else c.n end,
  status = case
    when c.open_cancel then 'unclear'
    when not c.must then 'not_required'
    when c.dues is null then 'unclear'
    when c.n = 0 then case when c.reinst is not null then 'reinstated'
                           when c.restart is null and c.latest_period is null then 'new'
                           else 'clear' end
    when c.n = 1 then 'one'
    when c.n = 2 then case when c.passed then 'two_recent' else 'two' end
    else case when c.as_of - c.dues[3] <= 365 then 'three_pending' else 'unclear' end end,
  next_due = case when c.dues is null or c.n = 3 then null
                  when c.n = 0 then coalesce(c.ahead, c.dues[1])
                  else c.ahead end,
  file_by = case when c.dues is null or c.n = 3 then null
                 when c.n = 0 then public.business_day_on_or_after(coalesce(c.ahead, c.dues[1]))
                 when c.ahead is not null then public.business_day_on_or_after(c.ahead) end,
  cancel_on = case when c.dues is not null then c.dues[3] end,
  extended_last_day = case when c.dues is not null and c.can_extend
                           then public.business_day_on_or_after((c.dues[3] + interval '6 months')::date) end,
  revoked_on = case when c.open_cancel then c.rv end,
  reinstated_on = case when c.dues is not null then c.reinst end
  from counted c
 where c.ein = o.ein;

revoke all on function public.org_date_fault(public.org, date, date) from public, anon, authenticated;
revoke all on function public.cancelled_group_guard() from public, anon, authenticated;
