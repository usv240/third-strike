# For a developer

You want the dates in your own app, a spreadsheet script or an AI assistant. This page covers the API, the MCP server, the calendar feeds and the three checks that show the answers cannot be moved. It takes about five minutes.

## 1. Get a key and send a request

Open [Developers](https://third-strike.amplify.app/developers). One press makes a free starter key, and the console sends a live request with it.

![The live console with a reply for the sample group](img/11-console.jpg)

```bash
curl "https://third-strike.amplify.app/api/v1/orgs/sample" \
  -H "Authorization: Bearer YOUR_KEY"
```

| Request | Returns |
|---|---|
| `GET /api/v1/orgs/{ein}` | One group: status, years missing, the File by date, the rule that gave it, and the steps |
| `GET /api/v1/orgs/{ein}/timeline` | The group's filed and missing years |
| `GET /api/v1/search?q=` | Groups by name, school or EIN |
| `POST /api/v1/batch` | Many EINs in one call |
| `GET /api/v1/stats`, `/coverage` | Counts by status, and how much of each state is loaded |
| `GET /api/v1/rules` | The date rules as data |
| `GET /api/v1/releases/latest` | The IRS file dates behind every answer |
| `GET /api/v1/signing-key` | The public half of the AWS KMS key that signs cards |

The full description is the [OpenAPI 3.1 document](https://third-strike.amplify.app/api/v1/openapi.json). Every reply carries rate-limit headers and the data release it was read from. Apps should show `visible_status`, the words the site itself uses.

## 2. Connect an AI assistant

The MCP server is at `https://third-strike.amplify.app/api/mcp`, over HTTP. It has three tools, `check_group`, `search_groups` and `explain_rule`, and one resource, `thirdstrike://release/latest`. Every sentence the tools return is written by code from the IRS record, so an assistant quotes the same date the card shows.

## 3. Try to change an answer

[Try to change the answer](https://third-strike.amplify.app/change-the-answer) runs six attempts against the live database: a hostile note to the AI, direct writes of a wrong answer and a moved date, the publishable key, and a delete on the log. Each shows what was sent and what Postgres said back.

![Six tries held, with the counter of answers changed at 0](img/12-bench.jpg)

Two triggers do the holding. One works the answer out again from the group's IRS record on every write, and the other does the same for the years missing and the dates. To run the same tries from a terminal:

```bash
npm run check:live
```

## 4. Check a signed copy

On any group page, "Get a signed copy" signs the card's lines with an ECDSA P-256 key held in AWS KMS. The copy has its own page, which checks the signature in your browser with WebCrypto and gives the openssl steps to check it offline.

![A signed copy checked in the browser](img/13-verify.jpg)

The public key is committed at [`public-key/third-strike-signing.pem`](../../public-key/third-strike-signing.pem), and the browser check refuses a served key with any other fingerprint.

## 5. Run it yourself

```bash
npm ci
aws amplifygen3 local init --type fullstack     # once
aws amplifygen3 local run                        # backend on :3001, site on :3000
npm run check                                    # types, lint and the unit tests
```

The [README](../../README.md#run-it-yourself) has the seed lines and every test command. The date rule lives in [`pipeline/rules.py`](../../pipeline/rules.py) and again in SQL in [`migrations/`](../../migrations/), and the SQL copy checks every row the pipeline loads.

## Good to know

- A starter key is for trying things out, with a daily limit shown on the Developers page.
- Calendar feeds are described under Calendars on the Developers page.
- The API is read-only. Nothing a caller sends can change a stored answer.
