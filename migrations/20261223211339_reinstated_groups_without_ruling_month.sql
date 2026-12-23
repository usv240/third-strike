-- reinstated groups without ruling month
--
-- Follows 20261223205645_reinstated_count_and_record_check.sql. A reinstated group with no form on record
-- and no ruling month in the IRS file was stored as "new", with no reinstatement date on its row, so the
-- step before this one could not see it. The reinstatement date is in public.revocation. This step copies
-- it onto the row and works the dates out from the tax year of the reinstatement (Rule R), in one
-- statement, so the trigger checks each row once with every column in place. Six rows on the day it was
-- written.

with src as (
  select o.ein, v.reinstated_on as reinst, r.as_of, r.built_at::date as built,
         public.due_dates(o.latest_period, o.ruling_ym, o.acct_pd, v.reinstated_on) as dues
    from public.org o
    join public.data_release r on r.id = o.release_id
    join lateral (select x.reinstated_on from public.revocation x where x.ein = o.ein order by x.revoked_on desc limit 1) v on true
   where o.reinstated_on is null and v.reinstated_on is not null and o.status = 'new'
     and (coalesce(o.filing_req in (1, 2), false) or coalesce(o.pf_filing_req <> 0, false))
     and public.restart_year(v.reinstated_on, o.ruling_ym, o.acct_pd, o.latest_period) is not null
), counted as (
  select s.*,
         (select count(*) from unnest(s.dues) x where x <= s.as_of)::int as n,
         (select min(x) from unnest(s.dues) x where x > s.as_of and x > s.built) as ahead,
         exists (select 1 from unnest(s.dues) x where x > s.as_of and x <= s.built) as passed
    from src s
)
update public.org o set
  reinstated_on = c.reinst,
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
