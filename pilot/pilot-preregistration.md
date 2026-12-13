# Third Strike pilot: pre-registration

The cohort was drawn from IRS files downloaded December 7 to 13, 2026. It was sealed on December 13, 2026, before any note was sent. This page is published in the GitHub Release `pilot-cohort-2026-12-13`, together with:
- the cohort fingerprint;
- the SHA-256 of the three IRS input files.

The release page and the three IRS file URLs each get a Wayback Machine capture.

## The question

A small Georgia nonprofit has two yearly IRS forms missing. If it gets one short, kind note giving the exact last day to file, is it more likely to file in time?

## Who is in the pilot

The groups come from three IRS files:
- the exempt organization master file for Georgia (`eo_ga.csv`, posted December 2026);
- the revocation list (December 8, 2026);
- the e-Postcard file (December 7, 2026).

A group is included if it has to file a yearly form and its record shows two yearly forms missing. The script `cohort.py`, run on those three files, reproduces the list exactly.

| Group | Last day under the law | Count | Role |
|---|---|---|---|
| January cohort | January 15, 2027 | 20 (16 e-Postcard filers, 4 longer-form filers) | Notes go to every group with a public contact |
| February cohort | February 15, 2027 | 27 (18 e-Postcard filers, 9 longer-form filers) | Notes go to every group with a public contact |
| December comparison | December 15, 2026 | 22 | Too late to write to; no notes; used as a drift check |
| New groups | First form due January to March 2027 | 63 | A "Welcome, new treasurer" sheet to every group with a public contact |

- **Reached:** each January and February group is marked "reached" if a public contact was found before sealing (27 of 47), or "no public contact" (20 of 47). For 4 of the reached groups, the contact is a parent organisation, such as a school or a state body, so "reached" there means "reached through the parent".
- **Possibly inactive:** public searches suggest 6 of the 47 may no longer be active. They stay in the cohort.

## Primary measure (decided now, before any note)

**Intention to treat, e-Postcard filers.** The measure is the share of all 34 January and February e-Postcard filers that file in time, whether or not they were reached.

- **Baseline:** in the same months of 2025, 7 of 49 e-Postcard filers filed in time (14%, Georgia, November 2024 test).
- **Positive signal:** at least 9 of 34 file in time. A one-sided exact binomial test against 14% gives p = 0.045. If the true rate were 35%, this test would detect it about 89% of the time.
- **Why only e-Postcard filers:** longer-form filers (Form 990 or 990-EZ) can extend their date by six months with Form 8868. They also file in time about twice as often. They make up 28% of this cohort but only 8% of the 2025 baseline, so mixing them in would make the pilot look better than it is.

**Filed in time** means two things, both read from IRS files:
- the master file posted about nine months after the last day (the same lag as the baseline) shows a newer tax period;
- the revocation list of that month shows no revocation on that last day.

## Secondary measures (shown, not claimed as cause)

1. **Reached against no public contact,** within the 47 January and February groups. Groups with a findable contact may differ in other ways, so this comparison is shown, not claimed.
2. **Drift check.** The 22 December groups got no note. Their filed-in-time share is compared with 2 of 21 (10%) for December 15, 2024. If they also beat their baseline clearly, a better main result is read as drift, not the effect of the notes.
3. **Longer-form filers.** The 13 January and February groups that file the 990 or 990-EZ are counted after their extended last days (July 15 and August 15, 2027), against the same group in 2025 (1 of 4).
4. **New groups.** The 63 groups are compared with the 2025 rate for new groups: 35 of 81 (43%) had a first form on the master file by November 2025. This comparable result arrives in about November 2027. Until then, the site shows only how many welcome sheets were sent.

## When results arrive

The IRS posts these files monthly. Interim counts come from each monthly posting and are labelled "filed, not yet confirmed in time". The final comparison uses the master file and revocation list posted about nine months after each last day:
- about October 2027 for January;
- about November 2027 for February.

Every update shows the posting date it comes from.

## How anyone can check this later

- **The fingerprint** is the SHA-256 of the sorted lines `ein,cohort,reached`, followed by a private salt.
- **After the IRS has posted every outcome** (about November 2027), we publish those lines and the salt, the same way the prediction ledger handles resolved predictions. The EINs are already public in IRS files.
- **The three IRS input files** are saved, and their SHA-256 values are in the release, so `cohort.py` can be re-run on the same inputs.

## What is never published

Group names, contact details and the notes themselves.

## Honest limits

- The groups are few, so this is a pilot, not a trial. Every rate is shown with its count.
- Results are published whatever they show.
