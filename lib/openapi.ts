// OpenAPI 3.1 description of /api/v1. Served open at /api/v1/openapi.json and checked by the contract test.

/**
 * Every value of visible_status, the statuses the site shows. The Org schema lists them from here, and /developers
 * counts them from here, so the page and this document always agree.
 */
export const VISIBLE_STATUS_CODES = ["all_good", "one_year_missing", "two_years_missing", "last_day_passed", "check_irs_record", "cancelled", "no_form_needed"] as const;

const err = { $ref: "#/components/responses/Error" };
// A 401 names the scheme in WWW-Authenticate; a 405 names the methods the endpoint takes in Allow.
const noKey = { $ref: "#/components/responses/Unauthorized" };
const wrongMethod = { $ref: "#/components/responses/MethodNotAllowed" };
// The one shape every error has, whatever the status.
const errorContent = {
  "application/json": {
    schema: {
      type: "object", required: ["error"],
      properties: {
        error: {
          type: "object", required: ["code", "message", "request_id"],
          properties: {
            code: { enum: ["bad_request", "unauthorized", "not_found", "method_not_allowed", "too_large", "rate_limited", "upstream_busy", "internal"] },
            message: { type: "string" }, next: { type: "string" }, request_id: { type: "string" },
          },
        },
      },
    },
  },
};
const keyed = { security: [{ bearer: [] }] };
const limits = {
  "X-RateLimit-Limit": { schema: { type: "integer" } },
  "X-RateLimit-Remaining": { schema: { type: "integer" } },
  "X-RateLimit-Reset": { schema: { type: "integer" }, description: "Unix seconds" },
};
const ok = (schema: object, description = "OK") => ({ description, headers: limits, content: { "application/json": { schema } } });
const einParam = {
  name: "ein", in: "path", required: true,
  description: "9-digit EIN, with or without the dash, or the word sample for the made-up sample group",
  schema: { type: "string", examples: ["sample", "00-1234567"] },
};

export function openapi(server: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Third Strike API",
      version: "1.0.0",
      summary: "Where a small nonprofit stands with its yearly IRS form, from public IRS files.",
      description:
        "Free starter keys on /developers: 200 calls a day for 30 days. Every response is private and never cached at the edge. Errors share one shape on every status: a path under /api/v1 outside this document answers 404 with the code not_found, a method an endpoint leaves out answers 405 with the code method_not_allowed and an Allow header, and a 401 carries a WWW-Authenticate header. Please use the data kindly and build no public lists of groups with missing years. Data: IRS via Third Strike.",
      license: { name: "MIT", identifier: "MIT" },
    },
    servers: [{ url: server }],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "ts_live_... starter key, or ts_demo_shared" } },
      responses: {
        Error: { description: "Error", content: errorContent },
        Unauthorized: {
          description: "The request has no key, or the key is unknown, expired, revoked or in the wrong shape. Code unauthorized.",
          headers: {
            "WWW-Authenticate": {
              schema: { type: "string", examples: ['Bearer realm="Third Strike API"', 'Bearer realm="Third Strike API", error="invalid_token"'] },
              description: "The scheme to use: a bearer key in the Authorization header. A key that was sent and is not good adds error=\"invalid_token\".",
            },
          },
          content: errorContent,
        },
        MethodNotAllowed: {
          description: "The endpoint takes another method. Code method_not_allowed.",
          headers: { Allow: { schema: { type: "string", examples: ["GET, HEAD, OPTIONS"] }, description: "The methods this endpoint takes" } },
          content: errorContent,
        },
      },
      schemas: {
        Org: {
          type: "object",
          required: ["ein", "name", "status", "visible_status", "status_label", "missing_years", "filing", "links", "release"],
          properties: {
            ein: { type: "string", examples: ["00-1234567"] },
            name: { type: "string" }, legal_name: { type: "string" },
            city: { type: ["string", "null"] }, state: { type: ["string", "null"] }, zip: { type: ["string", "null"] },
            status: { enum: ["not_required", "new", "clear", "reinstated", "one", "two", "two_recent", "three_pending", "unclear", "revoked", "revoked_window"] },
            visible_status: { enum: VISIBLE_STATUS_CODES, description: "check_irs_record: the third due date passed more than a year before the IRS file date and the group is still listed, so the record is to be checked (many such groups are covered by a parent organization's form). Show this one in apps. last_day_passed: the third due date has passed in the IRS file but the IRS has not posted a cancellation; a form filed in time still counts, so ask the treasurer first." },
            status_label: { type: "string" },
            missing_years: { type: "integer", minimum: 0, maximum: 3 },
            verdict: { enum: ["file_now", "check_first", null], description: "For a group with missing years, what to do first, from the measured rule. The database holds the stored copy of this answer to the rule. Null for every other group." },
            check_first_step: { type: ["string", "null"], description: "When verdict is check_first, the one check to make before filing, in plain words written by code. Null otherwise.", examples: ["Look up the group's latest Form 990 or 990-EZ on the IRS Tax Exempt Organization Search, and ask the treasurer whether Form 8868 was filed for more time, then file."] },
            note: { type: ["string", "null"] },
            filing: {
              type: "object",
              properties: {
                required_form: { type: "string" }, rule: { enum: ["A", "B", "R", null], description: "A: counted from the latest form on record. B: no form on record, counted from the ruling month. R: reinstated, counted from the tax year the IRS approved the reinstatement." }, latest_period: { type: ["string", "null"], examples: ["2023-12"] },
                file_by: { type: ["string", "null"], format: "date", description: "The due date of the next yearly form, moved to the next business day when it falls on a weekend or federal holiday" },
                opens_on: { type: ["string", "null"], format: "date", description: "The first day the next yearly form can be filed: the day after its tax year ends" },
                open_now: { type: ["boolean", "null"], description: "True once today (Eastern time) is on or after opens_on, so the next form can be filed now" },
                file_by_extended: { type: ["string", "null"], format: "date", description: "The last day for the next form if Form 8868 was filed by file_by: six months later, moved to the next business day. Null for e-Postcard filers, which have no extension" },
                cancel_on: { type: ["string", "null"], format: "date", description: "The legal date of the third missing year" },
                extended_last_day: { type: ["string", "null"], format: "date", description: "The last day for the third missing year's form if Form 8868 was filed in time: six months after cancel_on, moved to the next business day. Null for e-Postcard filers. For a group with two missing years it is the same as file_by_extended" },
                days_left: { type: ["integer", "null"] },
              },
            },
            record_to_check: { enum: ["lists_disagree", "no_date", "stale", null], description: "Set when status is unclear. lists_disagree: the IRS list of cancelled groups shows a cancellation with nothing after it, and the master file still lists the group. no_date: no yearly form and no ruling month on file. stale: a third due date more than a year before the IRS file date, on a group still in the master file." },
            revocation: {
              type: "object",
              properties: {
                revoked_on: { type: ["string", "null"], format: "date", description: "The day the IRS cancelled the status, from its list of cancelled groups" },
                posted_on: { type: ["string", "null"], format: "date", description: "The day the IRS posted that cancellation on its list" },
                reinstated_on: { type: ["string", "null"], format: "date" },
                backdating_until: { type: ["string", "null"], format: "date", description: "For status revoked or revoked_window: 15 months after the later of revoked_on and posted_on, the last day for the simpler request to restore the status back to revoked_on (Rev. Proc. 2014-11, sections 4 and 5)" },
                backdating_open: { type: ["boolean", "null"], description: "True while today (Eastern time) is on or before backdating_until" },
                times_cancelled: { type: ["integer", "null"], description: "How many times the group is on the IRS list of cancelled groups. More than once closes the streamlined request (section 4) to it" },
              },
            },
            group_exemption: { type: ["string", "null"] }, ruling_year: { type: ["integer", "null"] },
            links: {
              type: "object",
              properties: { page: { type: "string" }, calendar: { type: ["string", "null"] }, subscribe: { type: ["string", "null"] }, report: { type: "string", description: "Where a person reports a date that looks wrong; we check it against the next IRS files." }, irs_teos: { type: ["string", "null"] } },
            },
            release: { type: "object", properties: { id: { type: "integer" }, as_of: { type: "string", format: "date" } } },
          },
        },
      },
    },
    paths: {
      "/api/v1/orgs/{ein}": {
        get: { summary: "One group by EIN", ...keyed, parameters: [einParam], responses: { 200: ok({ $ref: "#/components/schemas/Org" }), 400: err, 401: noKey, 405: wrongMethod, 404: err, 429: err } },
      },
      "/api/v1/orgs/{ein}/timeline": {
        get: {
          summary: "Year-by-year history", ...keyed, parameters: [einParam],
          responses: {
            200: ok({
              type: "object",
              properties: {
                ein: { type: "string" },
                years: { type: "array", items: { type: "object", properties: { tax_year: { type: "integer" }, state: { enum: ["filed", "missing", "passed", "due", "last_day", "upcoming"], description: "passed: a due date that passed after the IRS file date, so the file cannot show yet whether the form went in." }, detail: { type: "string" } } } },
              },
            }),
            401: noKey, 405: wrongMethod, 404: err, 429: err,
          },
        },
      },
      "/api/v1/search": {
        get: {
          summary: "Find groups by name, forgiving spelling", ...keyed,
          parameters: [
            { name: "q", in: "query", required: true, schema: { type: "string", minLength: 2, maxLength: 120 } },
            { name: "state", in: "query", schema: { type: "string", pattern: "^[A-Za-z]{2}$" } },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 25, default: 10 } },
          ],
          responses: { 200: ok({ type: "object", properties: { query: { type: "string" }, results: { type: "array", items: { $ref: "#/components/schemas/Org" } } } }), 400: err, 401: noKey, 405: wrongMethod, 429: err },
        },
      },
      "/api/v1/batch": {
        post: {
          summary: "Check up to 500 groups by EIN or name", ...keyed,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object", required: ["items"],
                  properties: { items: { type: "array", maxItems: 500, items: { type: "object", properties: { ein: { type: "string" }, name: { type: "string" }, city: { type: "string" }, state: { type: "string" } } } } },
                },
              },
            },
          },
          responses: {
            200: ok({
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      input_index: { type: "integer" }, confidence: { enum: ["exact", "high", "medium", "low", "none"] },
                      match: { oneOf: [{ $ref: "#/components/schemas/Org" }, { type: "null" }] },
                      candidates: { type: "array", items: { $ref: "#/components/schemas/Org" } },
                    },
                  },
                },
              },
            }),
            400: err, 401: noKey, 405: wrongMethod, 413: err, 429: err,
          },
        },
      },
      "/api/v1/stats": {
        get: {
          summary: "Counts by status for the release, for one code from /api/v1/coverage",
          ...keyed,
          parameters: [{ name: "state", in: "query", description: "A two-letter code that /api/v1/coverage lists. XX stands for the groups with no US state on file.", schema: { type: "string", default: "GA", pattern: "^[A-Za-z]{2}$" } }],
          responses: {
            200: ok({
              type: "object",
              properties: {
                state: { type: "string" }, label: { type: "string", description: "Only with state=XX: what the code stands for, in words", examples: ["No US state on file"] },
                total: { type: "integer" }, scope: { type: "string", enum: ["full", "part"] }, in_irs_file: { type: "integer" }, loaded: { type: "string" },
                counts_by_visible_status: { type: "object", additionalProperties: { type: "integer" } }, counts_by_status: { type: "object", additionalProperties: { type: "integer" } },
                cancelled_recently: {
                  type: "object",
                  description: "Groups the IRS cancelled that are in no master file. Counted apart from total and from the counts by status.",
                  properties: {
                    total: { type: "integer" },
                    backdating_open: { type: "integer", description: "How many are still inside the 15 months for asking the IRS to backdate the new approval" },
                    posted_since: { type: ["string", "null"], format: "date", description: "The earliest IRS posting day among them" },
                    note: { type: "string" },
                  },
                },
              },
            }),
            400: err, 401: noKey, 404: err, 405: wrongMethod, 429: err,
          },
        },
      },
      "/api/v1/coverage": {
        get: {
          summary: "Which states are loaded, how many groups each holds, and the IRS file date each was loaded from",
          ...keyed,
          responses: {
            200: ok({
              type: "object",
              properties: {
                total: { type: "integer" }, part_groups: { type: "integer" }, part_as_of: { type: ["string", "null"], format: "date" },
                loaded_in_part: { type: "string" },
                cancelled_recently: {
                  type: "object",
                  description: "Groups the IRS cancelled that are in no master file, from every state. Counted apart from total.",
                  properties: { total: { type: "integer" }, backdating_open: { type: "integer" }, posted_since: { type: ["string", "null"], format: "date" }, note: { type: "string" } },
                },
                states: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      state: { type: "string", description: "A two-letter state or territory code. XX stands for the groups with no US state on file, and /api/v1/stats?state=XX counts them." },
                      label: { type: "string", description: "Only on the code XX: what the code stands for, in words", examples: ["No US state on file"] },
                      scope: { type: "string", enum: ["full", "part"] }, groups: { type: "integer" },
                      in_irs_file: { type: "integer" }, as_of: { type: "string", format: "date" },
                    },
                  },
                },
              },
            }),
            401: noKey, 405: wrongMethod,
            429: err,
            503: err,
          },
        },
      },
      "/api/v1/releases/latest": {
        get: { summary: "Which IRS files the data comes from, and the sealed ledger", ...keyed, responses: { 200: ok({ type: "object" }), 401: noKey, 405: wrongMethod, 429: err } },
      },
      "/api/v1/signing-key": {
        get: {
          summary: "The public key that signs result cards and the IRS watch report (ECDSA P-256, held in AWS KMS). No key needed.",
          security: [],
          responses: {
            200: ok({
              type: "object",
              properties: {
                key_id: { type: "string" }, algorithm: { type: "string" }, curve: { type: "string" },
                signature_encoding: { type: "string" }, spki_der_base64: { type: "string" }, pem: { type: "string" },
              },
            }),
            405: wrongMethod,
            503: err,
          },
        },
      },
      "/api/v1/rules": {
        get: { summary: "The rules, machine-readable", ...keyed, responses: { 200: ok({ type: "object" }), 401: noKey, 405: wrongMethod, 429: err } },
      },
      "/api/v1/keys/self": {
        delete: {
          summary: "Revoke the starter key that makes the call. Not counted against the daily limit; the shared demo key stays on.",
          ...keyed,
          responses: { 200: ok({ type: "object", properties: { revoked: { type: "boolean" }, revoked_at: { type: ["string", "null"], format: "date-time" } } }), 400: err, 401: noKey, 405: wrongMethod },
        },
      },
    },
  };
}
