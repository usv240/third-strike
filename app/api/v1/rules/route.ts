import { apiJson, authenticate, preflight, RULES } from "@/lib/api";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

async function handleGET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  return apiJson(
    {
      rules: RULES,
      sources: [
        "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard",
        "https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption",
      ],
      note: "Third Strike explains public IRS rules. The IRS makes every decision.",
    },
    caller,
  );
}

export const GET = observed("/api/v1/rules", handleGET);
