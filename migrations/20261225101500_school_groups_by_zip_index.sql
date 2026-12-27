-- The district page asks for the school parent groups and boosters in up to forty ZIP codes. The ZIP index found every
-- group in those ZIP codes, and Postgres then ran the name test (a regular expression, on two columns) on each one:
-- 16,749 rows for forty large ZIP codes, 0.7 to 0.8 seconds measured on December 25, 2026 on a copy the size of
-- production, four queries a request. On the live site 17 district requests in two days ran past the 2.5 second limit
-- and were answered "resting".
--
-- These two indexes hold only the school groups, in ZIP code then name order, which is the order the page reads them in.
-- The same count then took 12 milliseconds and the cancelled groups under 1 millisecond on that copy. Nothing is stored
-- twice and no table is rewritten: building them took 9 and 4 seconds there, and reads go on while they build.
--
-- The condition is the one in lib/district-sql.ts, letter for letter (tests/unit/district-sql.test.ts checks it).
-- Postgres uses a partial index only when the query carries the same condition.

create index if not exists org_school_zip on public.org (zip5, display_name) where (ntee like 'B94%' or display_name ~* '\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night' or name ~* '\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night');
create index if not exists cancelled_group_school_zip on public.cancelled_group (zip5, display_name) where (display_name ~* '\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night' or name ~* '\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night');
