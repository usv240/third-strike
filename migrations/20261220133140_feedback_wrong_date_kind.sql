-- "Report a wrong date" on every group page and in the API: a correction kind of its own, so the monthly check
-- against the next IRS files can start with the dates people say are off.
alter table public.feedback drop constraint if exists feedback_kind_check;
alter table public.feedback
  add constraint feedback_kind_check
  check (kind in ('already_filed', 'different_name', 'closed', 'wrong_date', 'other'));
