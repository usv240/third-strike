"""Gate, part 3 of the IRS watch: the rule in SQL checks every rebuilt row.

The pipeline works out each group's dates in Python (pipeline/rules.py). The database holds the same rule in SQL
(migrations/20261218203237_date_guard_on_org.sql), and its trigger refuses any row whose years missing, cancel date
or File by date differ from it. This script applies every migration to an empty Postgres, loads the rebuilt table
through that trigger, then counts the rows where the SQL rule agrees with what Python stored. The result is added
to watch.json as "sql_rule", which /status shows.

Usage: python -I pipeline/sql_parity.py --sql <georgia-full.sql> --watch watch.json
Connection settings come from the usual PGHOST, PGUSER, PGPASSWORD and PGDATABASE variables.
"""
import argparse
import glob
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
MIGRATIONS = sorted(glob.glob(os.path.join(HERE, "..", "migrations", "*.sql")))

# Amplify's managed Postgres has these already; a plain one needs them before the first migration.
BOOTSTRAP = """
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists extensions;
"""

PARITY = """select count(*)::int, count(*) filter (where public.org_date_fault(o, r.as_of, r.built_at::date) is null)::int
from public.org o join public.data_release r on r.id = o.release_id"""


def psql(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", *args], capture_output=True, text=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sql", required=True)
    ap.add_argument("--watch", required=True)
    a = ap.parse_args()

    with open(a.watch, encoding="utf-8") as f:
        watch = json.load(f)

    if not os.path.exists(a.sql):
        watch["sql_rule"] = None
        print("No rebuild this week, so there is no table to check.")
    else:
        t0 = time.time()
        result: dict = {"migrations": [os.path.basename(m) for m in MIGRATIONS]}
        steps = [("bootstrap", ["-c", BOOTSTRAP])] + [(os.path.basename(m), ["-f", m]) for m in MIGRATIONS] + [("load", ["-f", a.sql])]
        for name, args in steps:
            r = psql(*args)
            if r.returncode != 0:
                # A row the trigger refuses stops the load here, with the trigger's own sentence.
                result.update({"ok": False, "failed_at": name, "error": (r.stderr.strip().splitlines() or ["unknown error"])[-1][:400]})
                break
        else:
            r = psql("-tA", "-F", " ", "-c", PARITY)
            rows, agree = (int(x) for x in r.stdout.split())
            result.update({"ok": rows > 0 and agree == rows, "rows": rows, "agree": agree})
        result["seconds"] = round(time.time() - t0)
        watch["sql_rule"] = result
        print(json.dumps(result, indent=2))

    with open(a.watch, "w", encoding="utf-8") as f:
        json.dump(watch, f, indent=2)
    if watch["sql_rule"] is not None and not watch["sql_rule"]["ok"]:
        sys.exit("The rule in SQL and the rule in Python disagree on the rebuilt table; see watch.json.")


if __name__ == "__main__":
    main()
