-- reinstated count and record check
--
-- Two changes to the rule the date guard holds, found by an outside audit on December 23, 2026.
--
-- Rule R. A group the IRS reinstated after a cancellation starts a new count of three years with the tax
-- year in which the IRS approved the reinstatement (Rev. Proc. 2014-11, section 9.01). Until now the count
-- still ran from the last form filed before the cancellation, so a group reinstated this autumn could read
-- as three years missing. The IRS file gives two dates: the day the reinstatement took effect, which can
-- reach back to the cancellation, and the month of the new ruling letter. The later of the two is the
-- approval month. A form on record for that tax year or a later one puts the group back on Rule A.
--
-- The status "unclear". A third due date that passed more than 365 days before the IRS file date, on a
-- group the IRS file still lists, is a record to check and not a cancellation about to be posted: of the
-- 15,059 cancellations since 2019 in the IRS list, half were posted within 89 days of that date and nine
-- in ten within 271 days. Many such groups file through a parent organisation.
--
-- The rule changes here and in pipeline/rules.py together. This migration also moves every row the change
-- touches, and the trigger checks each moved row against the new rule as it is written.

-- The year the first tax year of a new count ends in, or null when Rule R does not apply.
create function public.restart_year(reinstated date, ruling_ym int, acct_pd int, latest_period int) returns int
  language sql immutable
  set search_path = ''
  as $$
    select case
      when reinstated is null or acct_pd is null or acct_pd not between 1 and 12 then null
      when latest_period is not null and latest_period >= f.fy * 100 + acct_pd then null
      else f.fy
    end
    from (
      select case when acct_pd >= a.ym % 100 then a.ym / 100 else a.ym / 100 + 1 end as fy
        from (select greatest(extract(year from reinstated)::int * 100 + extract(month from reinstated)::int,
                              coalesce(ruling_ym, 0)) as ym) a
    ) f
  $$;

-- The three due dates that decide a group's standing: Rule R first, then Rule A and Rule B as before.
create function public.due_dates(latest_period int, ruling_ym int, acct_pd int, reinstated date) returns date[]
  language sql immutable
  set search_path = ''
  as $$
    select case
      when r.y is not null then array[
        public.due_date(r.y, acct_pd), public.due_date(r.y + 1, acct_pd), public.due_date(r.y + 2, acct_pd)]
      else public.due_dates(latest_period, ruling_ym, acct_pd)
    end
    from (select public.restart_year(reinstated, ruling_ym, acct_pd, latest_period) as y) r
  $$;

-- The same check as before, reading the due dates through Rule R and telling a pending cancellation
-- from a record to check.
create or replace function public.org_date_fault(o public.org, as_of date, built date) returns text
  language plpgsql stable
  set search_path = ''
  as $$
  declare
    must boolean := coalesce(o.filing_req in (1, 2), false) or coalesce(o.pf_filing_req <> 0, false);
    dues date[];
    n int;
  begin
    if o.status in ('revoked', 'revoked_window') then
      if o.file_by is not null or o.next_due is not null then
        return 'a cancelled group carries no file-by date';
      end if;
      if o.revoked_on is null then
        return 'a cancelled group carries the day the IRS cancelled it';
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
      if o.status <> 'new' or o.missing <> 0 or o.file_by is not null or o.cancel_on is not null then
        return 'the IRS record holds no filing and no ruling month, so no date can be worked out';
      end if;
      return null;
    end if;
    n := (select count(*) from unnest(dues) x where x <= as_of);
    if o.missing is distinct from n then
      return format('the IRS record gives %s years missing and the row says %s', n, o.missing);
    end if;
    if o.cancel_on is distinct from dues[3] then
      return format('the rule gives %s as the day a third missed year cancels the exemption and the row says %s', dues[3], coalesce(o.cancel_on::text, 'none'));
    end if;
    if not (case n when 0 then o.status in ('clear', 'new', 'reinstated')
                   when 1 then o.status = 'one'
                   when 2 then o.status in ('two', 'two_recent')
                   else o.status = case when as_of - dues[3] <= 365 then 'three_pending' else 'unclear' end end) then
      if n = 3 then
        return format('a third due date of %s goes with the status "%s", and the row says "%s"', dues[3],
                      case when as_of - dues[3] <= 365 then 'three_pending' else 'unclear' end, o.status);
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

-- Rows on Rule R: every date is worked out again from the approval tax year.
with fixed as (
  select o.ein, r.as_of, r.built_at::date as built,
         public.due_dates(o.latest_period, o.ruling_ym, o.acct_pd, o.reinstated_on) as dues
    from public.org o
    join public.data_release r on r.id = o.release_id
   where public.restart_year(o.reinstated_on, o.ruling_ym, o.acct_pd, o.latest_period) is not null
     and o.status not in ('revoked', 'revoked_window', 'not_required')
     and (coalesce(o.filing_req in (1, 2), false) or coalesce(o.pf_filing_req <> 0, false))
), counted as (
  select f.*,
         (select count(*) from unnest(f.dues) x where x <= f.as_of)::int as n,
         (select min(x) from unnest(f.dues) x where x > f.as_of and x > f.built) as ahead,
         exists (select 1 from unnest(f.dues) x where x > f.as_of and x <= f.built) as passed
    from fixed f
)
update public.org o set
  rule = 'R',
  missing = c.n,
  status = case c.n when 0 then 'reinstated'
                    when 1 then 'one'
                    when 2 then case when c.passed then 'two_recent' else 'two' end
                    else case when c.as_of - c.dues[3] <= 365 then 'three_pending' else 'unclear' end end,
  next_due = case when c.n = 3 then null when c.n = 0 then coalesce(c.ahead, c.dues[1]) else c.ahead end,
  file_by = case when c.n = 3 then null
                 when c.n = 0 then public.business_day_on_or_after(coalesce(c.ahead, c.dues[1]))
                 when c.ahead is not null then public.business_day_on_or_after(c.ahead) end,
  cancel_on = c.dues[3],
  extended_last_day = case when o.filing_req = 1 or coalesce(o.pf_filing_req <> 0, false)
                           then (c.dues[3] + interval '6 months')::date end
  from counted c
 where c.ein = o.ein;

-- Rows whose third due date is long past, on groups the IRS file still lists.
update public.org o set status = 'unclear'
  from public.data_release r
 where r.id = o.release_id and o.status = 'three_pending' and r.as_of - o.cancel_on > 365;

revoke all on function public.restart_year(date, int, int, int) from public, anon, authenticated;
revoke all on function public.due_dates(int, int, int, date) from public, anon, authenticated;
revoke all on function public.org_date_fault(public.org, date, date) from public, anon, authenticated;
