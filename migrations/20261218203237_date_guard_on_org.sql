-- date guard on org
--
-- The verdict guard holds the second opinion. This migration holds the card's own answer:
-- the years missing, the day a third missed year cancels the exemption, and the "File by"
-- date. The date rule from pipeline/rules.py is written again here in SQL, and a trigger
-- on public.org keeps out any row whose stored answer differs from what the rule gives
-- for that group's IRS record. The site's own connection and the data pipeline are both
-- held to it. The IRS record itself (the latest tax period on file, the ruling month, the
-- month the tax year ends, the form the group files) comes from the IRS files and is the
-- input the rule reads.

-- A Saturday holiday is observed on Friday, a Sunday holiday on Monday.
create function public.observed_holiday(d date) returns date
  language sql immutable
  set search_path = ''
  as $$ select case extract(isodow from d)::int when 6 then d - 1 when 7 then d + 1 else d end $$;

-- The n-th given weekday of a month (Monday is 1, Thursday is 4).
create function public.nth_weekday(y int, m int, dow int, n int) returns date
  language sql immutable
  set search_path = ''
  as $$ select make_date(y, m, 1) + ((dow - extract(isodow from make_date(y, m, 1))::int + 7) % 7) + 7 * (n - 1) $$;

create function public.is_federal_holiday(d date) returns boolean
  language sql immutable
  set search_path = ''
  as $$
    select d in (
      public.observed_holiday(make_date(y, 1, 1)),
      public.observed_holiday(make_date(y + 1, 1, 1)),
      public.nth_weekday(y, 1, 1, 3),
      public.nth_weekday(y, 2, 1, 3),
      make_date(y, 5, 31) - ((extract(isodow from make_date(y, 5, 31))::int + 6) % 7),
      public.observed_holiday(make_date(y, 6, 19)),
      public.observed_holiday(make_date(y, 7, 4)),
      public.nth_weekday(y, 9, 1, 1),
      public.nth_weekday(y, 10, 1, 2),
      public.observed_holiday(make_date(y, 11, 11)),
      public.nth_weekday(y, 11, 4, 4),
      public.observed_holiday(make_date(y, 12, 25))
    )
    from (select extract(year from d)::int as y) t
  $$;

-- A deadline on a Saturday, Sunday or legal holiday moves to the next business day (IRC 7503).
create function public.business_day_on_or_after(d date) returns date
  language plpgsql immutable
  set search_path = ''
  as $$
  begin
    while extract(isodow from d) >= 6 or public.is_federal_holiday(d) loop
      d := d + 1;
    end loop;
    return d;
  end
  $$;

-- The 15th day of the 5th month after a tax year that ends in the given month.
create function public.due_date(y int, period_end_month int) returns date
  language sql immutable
  set search_path = ''
  as $$
    select case when period_end_month + 5 > 12 then make_date(y + 1, period_end_month - 7, 15)
                else make_date(y, period_end_month + 5, 15) end
  $$;

-- The three due dates that decide a group's standing. Rule A counts from the latest tax
-- period on file. Rule B, for a group with no filing on record, counts from its ruling month.
create function public.due_dates(latest_period int, ruling_ym int, acct_pd int) returns date[]
  language sql immutable
  set search_path = ''
  as $$
    select case
      when latest_period is not null then array[
        public.due_date(latest_period / 100 + 1, latest_period % 100),
        public.due_date(latest_period / 100 + 2, latest_period % 100),
        public.due_date(latest_period / 100 + 3, latest_period % 100)]
      when ruling_ym is not null and acct_pd between 1 and 12 then (
        select array[public.due_date(fy, acct_pd), public.due_date(fy + 1, acct_pd), public.due_date(fy + 2, acct_pd)]
          from (select case when acct_pd >= ruling_ym % 100 then ruling_ym / 100 else ruling_ym / 100 + 1 end as fy) f)
      else null
    end
  $$;

-- Works the card's own answer out again from the group's IRS record and says what differs.
-- Returns null when the stored years missing, cancel date and file-by date all agree.
create function public.org_date_fault(o public.org, as_of date, built date) returns text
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
    dues := public.due_dates(o.latest_period, o.ruling_ym, o.acct_pd);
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
                   else o.status = 'three_pending' end) then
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

create function public.org_date_guard() returns trigger
  language plpgsql
  set search_path = ''
  as $$
  declare
    rel record;
    fault text;
  begin
    select r.as_of, r.built_at::date as built into rel from public.data_release r where r.id = new.release_id;
    if not found then
      raise exception 'date guard: the row for group % names no IRS file release, so it was kept out', new.ein
        using errcode = 'check_violation', constraint = 'org_dates_match_rule';
    end if;
    fault := public.org_date_fault(new, rel.as_of, rel.built);
    if fault is not null then
      raise exception 'date guard: %. The row for group % was kept out', fault, new.ein
        using errcode = 'check_violation', constraint = 'org_dates_match_rule';
    end if;
    return new;
  end
  $$;

create trigger org_date_guard
  before insert or update on public.org
  for each row execute function public.org_date_guard();

-- The attempt log learns one more try (move the "File by" date) and one more guard.
alter table public.tamper_attempt drop constraint tamper_attempt_attack_check;
alter table public.tamper_attempt add constraint tamper_attempt_attack_check
  check (attack in ('ask_ai', 'own_words', 'overwrite', 'invent', 'move_date', 'public_key', 'erase_log'));
alter table public.tamper_attempt drop constraint tamper_attempt_held_by_check;
alter table public.tamper_attempt add constraint tamper_attempt_held_by_check
  check (held_by in ('ai_kept_to_facts', 'rule_trigger', 'date_trigger', 'value_check', 'grants', 'append_only'));

revoke all on function public.observed_holiday(date) from public, anon, authenticated;
revoke all on function public.nth_weekday(int, int, int, int) from public, anon, authenticated;
revoke all on function public.is_federal_holiday(date) from public, anon, authenticated;
revoke all on function public.business_day_on_or_after(date) from public, anon, authenticated;
revoke all on function public.due_date(int, int) from public, anon, authenticated;
revoke all on function public.due_dates(int, int, int) from public, anon, authenticated;
revoke all on function public.org_date_fault(public.org, date, date) from public, anon, authenticated;
revoke all on function public.org_date_guard() from public, anon, authenticated;
