// The test for "a school parent group or booster", as SQL, in one place. The district page's queries and the index in
// migrations/20261225101500_school_groups_by_zip_index.sql must carry the same text, letter for letter: Postgres uses a
// partial index only when the query's own condition is the index's condition. tests/unit/district-sql.test.ts reads
// the migration file and fails when the two differ. Pure, so the test needs no database.

// NTEE B94 is "Parent/Teacher Group". The name test catches the many school groups filed without that code.
export const SCHOOL_NAME = String.raw`\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night`;

/** public.org: the parent group code, or the name test on the shown name or the legal name. */
export const ORG_SCHOOL = `(ntee like 'B94%' or display_name ~* '${SCHOOL_NAME}' or name ~* '${SCHOOL_NAME}')`;
/** public.cancelled_group: the revocation list carries no NTEE code, so the name test alone. */
export const CANCELLED_SCHOOL = `(display_name ~* '${SCHOOL_NAME}' or name ~* '${SCHOOL_NAME}')`;

/** The two indexes, as the migration writes them. */
export const SCHOOL_INDEXES = [
  `create index if not exists org_school_zip on public.org (zip5, display_name) where ${ORG_SCHOOL};`,
  `create index if not exists cancelled_group_school_zip on public.cancelled_group (zip5, display_name) where ${CANCELLED_SCHOOL};`,
];
