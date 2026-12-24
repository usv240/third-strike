import { apiJson, authenticate, methodNotAllowed, preflight, RECORD_RULES, RULES } from "@/lib/api";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

async function handleGET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  return apiJson(
    {
      rules: RULES,
      // What the three counting rules leave open: records to check, days already past, and groups the IRS has cancelled.
      records: RECORD_RULES,
      sources: [
        "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard",
        "https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption",
        "https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated",
        "https://www.irs.gov/pub/irs-drop/rp-14-11.pdf",
      ],
      note: "Third Strike explains public IRS rules. The IRS makes every decision.",
    },
    caller,
  );
}

export const GET = observed("/api/v1/rules", handleGET);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("GET");
export { otherMethod as POST, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
