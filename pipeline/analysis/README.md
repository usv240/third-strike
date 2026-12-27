# Analysis scripts

These scripts compute every figure on the Proof and Learn pages from public files. They use only the Python standard library. Run them with `python -I`, which keeps the downloaded data folder off the import path.

## Data folder

Put the files in one folder and pass that folder as the first argument.

| File | Source |
|---|---|
| `eo_ga.csv` | IRS Exempt Organizations Business Master File, Georgia, current: https://www.irs.gov/pub/irs-soi/eo_ga.csv |
| `eo_ga_20241125124910.csv` | The same file as archived on November 25, 2024: https://web.archive.org/web/20241125124910id_/https://www.irs.gov/pub/irs-soi/eo_ga.csv |
| `eo_ga_20251116175537.csv` | The same file as archived on November 16, 2025: https://web.archive.org/web/20251116175537id_/https://www.irs.gov/pub/irs-soi/eo_ga.csv |
| `data-download-epostcard.txt` | IRS e-Postcard (Form 990-N) bulk file: https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip |
| `data-download-revocation.txt` | IRS automatic revocation list: https://apps.irs.gov/pub/epostcard/data-download-revocation.zip |

The national scripts (`national_today.py`, `national_recall.py`, `reach_income.py`, `reach_title1.py`, `extension_check.py`) take a root folder instead, holding:

- `irs-data/`: the files above
- `dl-irs-national/eo1.csv` to `eo4.csv`: the four regional master files from https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf
- `dl-census/acsdt5y2023-b19013.dat`: Census ACS 5-year 2019-2023, table B19013 (median household income by ZIP code area)
- `dl-nces/ccd_sch_029_2324_w_1a_073124.csv` and `ccd_sch_129_2324_w_1a_073124.csv`: NCES Common Core of Data, public schools, 2023-24

## Which script gives which figure

| Figure on the site | Script |
|---|---|
| Headline figures on Proof: caught in advance (1,926 of 2,570 and 1,661 of 2,261), later cancelled (3,590 of 5,650), exact-date share, filed in time; every field of `STATS.backtest` in `content/stats.ts` | `backtest_ab.py <data>` (rules A and B together) |
| The rule A chart on Proof (groups that had filed before) | `backtest.py <data>` |
| What it missed: groups absent from the file, new groups unflagged | `backtest.py <data>` (the missed breakdown at the end) |
| Cancelled groups with no yearly form ever on record | `neverfiled.py <data>` |
| New groups filing a first form within the year (pilot baseline) | `newbase.py`, `newgroups.py <data>` (rule B on the site is the `back=0` line) |
| Same-window baseline for the pilot | `baseline.py <data>` |
| Against simpler rules: the usual "three years" rule and rule A alone (/proof, Against the usual rule) | `baseline_naive.py <data>` |
| The same tests for school parent groups and booster clubs alone (/for-districts, `docs/RULES.md`) | `backtest_school.py <data>` |
| Against a second source: 300 groups from the live database compared with ProPublica's Nonprofit Explorer (/proof, Checked against a second source). Network: one request a second to the public API | `python -I crosscheck_propublica.py crosscheck/sample.csv CACHE_DIR crosscheck` |
| Group exemption and Form 990 filers filing in time (second-opinion facts) | `groupexempt.py <data>`, `factlift.py <data>` |
| "Groups like yours" peer rates on the group page | `peers.py <data>`, `peers_counts.py <data>` |
| Form 8868 extensions | `extension_check.py <root>` |
| National counts today (must file, two missing, due May 2027) | `national_today.py <root>` |
| Who it reaches: lowest-income fifth of ZIP codes | `reach_income.py <root>` |
| Who it reaches: high-poverty schools | `reach_title1.py <root> [seed]` |

The date rules themselves live in `pipeline/rules.py`, tested by `pipeline/tests/test_rules.py`. The scripts here repeat the same rules so each one runs alone.
