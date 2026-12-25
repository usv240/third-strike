-- The rule follows the calendar
--
-- A group's dates are worked out on the day an IRS file is loaded, and the next file can be weeks away. The site moves
-- a group on to its next date the morning after its last day (lib/today.ts). These functions keep the database in step:
-- - rule_verdict_on gives the rule's answer for one group on any day. With two years missing the answer is "file now"
--   up to and including the last day to file, and "check first" from the next morning, because the question is then
--   whether that form went in. rule_verdict is the same answer for today, Eastern time, and the guard on stored
--   second opinions reads it.
-- - org_date_fault takes the last day as the group's date until that day ends, also when a weekend or a holiday has
--   moved it past the 15th.

create function public.rule_verdict_on(p_ein int, p_day date) returns text
  language sql stable
  set search_path = ''
  as $$
    select case when o.filing_req = 1 or o.status = 'two_recent' or (o.status = 'two' and o.file_by < p_day) then 'check_first' else 'file_now' end
      from public.org o
     where o.ein = p_ein
  $$;

create or replace function public.rule_verdict(p_ein int) returns text
  language sql stable
  set search_path = ''
  as $$
    select public.rule_verdict_on(p_ein, (now() at time zone 'America/New_York')::date)
  $$;

revoke all on function public.rule_verdict_on(int, date) from public, anon, authenticated;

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
    -- The next due date is the first one after the IRS file date whose last day had yet to pass on the build day. That
    -- last day is the due date itself, or the next business day after a weekend or a holiday.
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
    if not (o.next_due = any (dues)) or o.next_due <= as_of or public.business_day_on_or_after(o.next_due) < built - 1
       or exists (select 1 from unnest(dues) x where x > as_of and x < o.next_due and x > built + 1) then
      return format('the next due date %s is not the one the rule gives', o.next_due);
    end if;
    if o.file_by is distinct from public.business_day_on_or_after(o.next_due) then
      return format('the rule gives %s as the day to file by and the row says %s', public.business_day_on_or_after(o.next_due), coalesce(o.file_by::text, 'none'));
    end if;
    return null;
  end
  $$;
