# Third Strike

Small nonprofits lose their federal tax exemption automatically after three missed yearly IRS forms. Third Strike shows a Georgia group how many years it has missed and gives it the exact last day to file, before the third miss.

Built for the AWS Builder Center hackathon "Amplify Your Ideas" (Social good). Built with AWS Amplify Gen 3, Amplify managed Postgres, Amazon Bedrock and Amazon S3, using the AWS Agent Toolkit.

Work in progress. A full README with the architecture diagram, citations and testing steps comes with the first deploy.

## Run it locally

Needs Node 22, Docker and the AWS CLI with `aws amplifygen3`.

```bash
npm ci
aws amplifygen3 local init --type fullstack   # once
aws amplifygen3 local run                      # backend on :3001, site on :3000
aws amplifygen3 local backend seed seed/georgia.sql
```

`seed/georgia.sql` holds a 4,654-group slice of the public IRS files. `pipeline/build_seed.py` rebuilds the full Georgia seed from the IRS files listed in it.

## The rule engine

`pipeline/rules.py` works out each group's missed years and last day from the IRS master file, the e-Postcard file and the revocation list. Tests: `python -m pytest pipeline/tests`.

## Pilot

`pilot/` holds the pre-registration for the outreach pilot, sealed before any note was sent, with the cohort fingerprint and the SHA-256 of the three IRS input files. See the GitHub Release `pilot-cohort-2026-12-13`.

## Licence

MIT. The Epilogue typeface is under the SIL Open Font License.
