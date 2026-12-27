# Picture captions

One sentence for each screenshot the submission can use, saying what the picture proves. The article and the Builder Center form can copy these as they stand.

Every figure below is read off the picture itself. Every group in every picture is Maple Ridge Band Boosters Inc, the made-up sample group, or a count. No picture names a real group.

"Taken" is the day the picture was made. "Retake" says whether the screen has changed since.

## The three the article draft names

| File | Caption | Taken | Retake |
|---|---|---|---|
| `docs/guides/img/02-card.jpg` | The card for the sample group gives one answer a treasurer can act on: 2 years missing, file by May 17, 2027, 144 days left. | December 24, 2026, live site | Yes. It shows the old seven-item menu and the old page layout. |
| `docs/guides/img/12-bench.jpg` | Visitors and the automated check tried 724 times to change a stored answer and changed 0, and all 6 tries on this visit were held. | December 24, 2026, live site | No, but the counter rises, so quote the figure with its date. |
| `docs/guides/img/13-verify.jpg` | A signed copy of a group's result is checked in the visitor's own browser and comes back "Genuine", against a key held in AWS KMS (fingerprint `20fcbbf75184b3bd`, signed December 22, 2026). | December 24, 2026, live site | Yes. It shows the old seven-item menu. |

`12-bench.jpg` also shows the line "A note talked the AI itself round in 2 of 61 tries. The database held every one." Use it if there is room for a second sentence: it is the point of the picture.

## The README picture

| File | Caption | Taken | Retake |
|---|---|---|---|
| `public/shots/carbon-card.jpg` | The whole result fits on one card: 2 of 3 missing, file by May 17, 2027, 155 days left, with the date of the IRS file it was read from (December 8, 2026). | December 13, 2026 | Yes. The stamp reads "File now"; until January 1, 2027 the page now reads "File from Jan 1". The place line has an old separator mark. |

## The pictures on `/stack`

| File | Caption | Taken | Retake |
|---|---|---|---|
| `public/shots/search.jpg` | Search forgives spelling: "mapel ridge band" finds the sample group as the first suggestion, tagged "2 years missing". | December 25, 2026, local copy of the site | No. |
| `public/shots/carbon-card.jpg` | See the README picture above. | December 13, 2026 | Yes. |
| `public/shots/second-opinion.jpg` | Two AIs argue both sides from seven numbered facts and every point cites one; the referee said "Check this first" with no strong sign of a delayed record, so the page kept "File now". | December 13, 2026 | Check after the deploy. |
| `public/shots/timeline.jpg` | The count is shown year by year: 2023 filed, 2024 and 2025 missing, and 2026 is the last day, due May 15, 2027. | December 13, 2026 | No. |

Fact F7 in `second-opinion.jpg` reads "In our November 2024 test, of Georgia groups with two missing years, 58% were later cancelled and 31% filed in time". Those are 1,152 and 612 of 2,000 groups in `content/stats.ts`.

## The guide pictures

| File | Used in | Caption | Retake |
|---|---|---|---|
| `docs/guides/img/01-search.jpg` | `treasurer.md`, `tesorero.md` | Typing "maple ridge band" brings up the sample group first, with its town, its EIN and "2 years missing". | Yes, old menu. |
| `docs/guides/img/02-card.jpg` | `treasurer.md` | See the first table. Under the card, "Groups like yours" gives the tested rate: 273 of 999 and 179 of 758 Georgia groups with two years missing filed in time. | Yes, old menu and old layout. |
| `docs/guides/img/03-steps.jpg` | `treasurer.md` | "What to do now" turns the date into six numbered steps beside the card, with the reminder form under them. | Yes, old layout. |
| `docs/guides/img/04-answers.jpg` | `treasurer.md` | Steps 3 to 6, the reminder form and the note for the next treasurer sit together beside the card. | Yes. See the note under this table. |
| `docs/guides/img/05-reminder.jpg` | `treasurer.md` | The reminder form says where the address goes: to Amazon SNS, which asks the person to confirm, and never into Third Strike's database. | Check after the deploy. |
| `docs/guides/img/06-tarjeta.jpg` | `tesorero.md` | The same card in Spanish: "Faltan 2 años", "Fecha límite 17 de mayo de 2027", "Quedan 144 días". | Check after the deploy. |
| `docs/guides/img/07-pasos.jpg` | `tesorero.md` | The years and the numbered steps are in Spanish too, so the whole path from search to filing can be read in one language. | Check after the deploy. |
| `docs/guides/img/08-district.jpg` | `district-office.md` | Three ZIP codes return 34 school groups, sorted by status (1 with two years missing, 10 with one), with 9 reminder letters ready to print. | No. |
| `docs/guides/img/10-list.jpg` | `district-office.md` | A whole list can be dropped in as a CSV or Excel file, and the file is read on the visitor's device: only names, cities and EINs are looked up. | Yes, old menu. |
| `docs/guides/img/11-console.jpg` | `developer.md` | The open API answers for the sample group with status 200 in 871 ms and the same answer as the card: `"verdict": "file_now"`, `"file_by": "2027-05-17"`. | No. |
| `docs/guides/img/12-bench.jpg` | `developer.md` | See the first table. | No. |
| `docs/guides/img/13-verify.jpg` | `developer.md` | See the first table. | Yes, old menu. |

Note on `04-answers.jpg`: its alt text in `treasurer.md` says "The e-Postcard answers, each with a Copy button", but the answers are not in the frame. Either retake it with the answers open or change the alt text to match the caption above.

## Not taken yet: the Agent Toolkit picture

**PLACEHOLDER. THERE IS NO PICTURE HERE YET. DO NOT SUBMIT THIS ROW AS IT STANDS.**

| File | Caption | State |
|---|---|---|
| `docs/agent-toolkit-proof/07-skill-in-use.png` (does not exist) | [Write this caption after the picture is taken, from what the picture shows.] | Not taken |

What the screenshot must show: one Claude Code window with the AWS Agent Toolkit's `aws-amplify` skill being loaded (skill version v3) and an `aws amplifygen3 deploy` command finishing with its "Deployment succeeded" line, with the date in view and every account ID, home path and email hidden.

Until it exists, the proof is text only: `docs/agent-toolkit-proof/` (CLI version, installed skills, skill metadata, deploy output for both environments, and the session's skill log) and `docs/AMPLIFY-SKILL.md`.

## How to retake the guide pictures

After the working copy is deployed, from the repo root:

```
node .shot-tmp/guides.mjs https://third-strike.amplify.app docs/guides/img
```

The script was written for the old group page. Some of its selectors ("What to do now", "Your e-Postcard answers") may need a look first, because the page now shows four things and one "more" control. After a retake, read each caption against its new picture: the days-left figures and the tries counter will have moved.

The four photographs in `public/photos/` are archive pictures, not screenshots. Their credits are in `docs/photo-credits.json`.
