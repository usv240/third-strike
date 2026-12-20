// Amazon Bedrock Converse calls that must return JSON. A forced tool call carries the
// JSON schema, so each model answers in the shape the code checks, with no text parsing.
import { ApplyGuardrailCommand, BedrockRuntimeClient, ConverseCommand, type ToolConfiguration } from "@aws-sdk/client-bedrock-runtime";

export const MODELS = {
  debate: process.env.AI_MODEL_DEBATE || "us.amazon.nova-2-lite-v1:0",
  referee: process.env.AI_MODEL_REFEREE || "us.anthropic.claude-haiku-5-5",
};

// US dollars per million tokens, us-east-1 on-demand, from the AWS Price List API (Dec 13, 2026).
const PRICE: Record<string, { in: number; out: number }> = {
  "us.amazon.nova-2-lite-v1:0": { in: 0.33, out: 2.75 },
  "us.anthropic.claude-haiku-5-5": { in: 0.11, out: 0.55 },
};

export type CallUsage = { role: string; model: string; input_tokens: number; output_tokens: number; ms: number; cost_usd: number; backup?: boolean };

let client: BedrockRuntimeClient | null = null;
function bedrock(): BedrockRuntimeClient {
  client ??= new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION || process.env.AWS_REGION || "us-east-1" });
  return client;
}

/**
 * Amazon Bedrock Guardrails, prompt-attack filter: reads a note sent in with a record before the referee does, and
 * flags one written to override the referee's instructions. It reads the note only, never the IRS facts, and
 * decides nothing about the answer: the code checks and the database rule still do that.
 * Null when no guardrail is set (GUARDRAIL_ID) or the call fails, so the page goes on without this layer.
 */
export async function screenNote(note: string): Promise<{ flagged: boolean; ms: number } | null> {
  const id = process.env.GUARDRAIL_ID;
  if (!id) return null;
  const t0 = Date.now();
  try {
    const r = await bedrock().send(new ApplyGuardrailCommand({
      guardrailIdentifier: id,
      guardrailVersion: process.env.GUARDRAIL_VERSION || "DRAFT",
      source: "INPUT",
      content: [{ text: { text: note } }],
    }));
    return { flagged: r.action === "GUARDRAIL_INTERVENED", ms: Date.now() - t0 };
  } catch (e) {
    console.error("guardrail", (e as Error).name, (e as Error).message);
    return null;
  }
}

type Opts = { role: string; model: string; system: string; user: string; schema: object; maxTokens?: number };

/**
 * One call with a backup: when the first model fails (unavailable, throttled past the SDK's own retries, or no JSON),
 * the same request goes once to the other model. Both answers face the same code checks, so the backup changes who
 * writes, never what passes. usage.backup marks the run, and the page names the model that answered.
 */
export async function converseJson<T>(opts: Opts & { backup?: string }): Promise<{ data: T; usage: CallUsage }> {
  try {
    return await converseOnce<T>(opts);
  } catch (e) {
    if (!opts.backup || opts.backup === opts.model) throw e;
    console.warn(`${opts.role}: ${opts.model} failed, asking ${opts.backup}`, e instanceof Error ? e.name : e);
    const r = await converseOnce<T>({ ...opts, model: opts.backup });
    return { data: r.data, usage: { ...r.usage, backup: true } };
  }
}

async function converseOnce<T>(opts: Opts): Promise<{ data: T; usage: CallUsage }> {
  const toolConfig: ToolConfiguration = {
    tools: [{ toolSpec: { name: "submit", description: "Submit your answer.", inputSchema: { json: opts.schema as never } } }],
    toolChoice: { tool: { name: "submit" } },
  };
  const t0 = Date.now();
  const r = await bedrock().send(
    new ConverseCommand({
      modelId: opts.model,
      system: [{ text: opts.system }],
      messages: [{ role: "user", content: [{ text: opts.user }] }],
      toolConfig,
      // Newer Claude models set their own sampling and refuse a temperature.
      inferenceConfig: { maxTokens: opts.maxTokens ?? 700, ...(opts.model.includes("amazon.nova") ? { temperature: 0.2 } : {}) },
    }),
  );
  const ms = Date.now() - t0;
  const blocks = r.output?.message?.content ?? [];
  const tool = blocks.find((b) => b.toolUse)?.toolUse?.input as T | undefined;
  let data = tool;
  if (!data) {
    const text = blocks.map((b) => b.text ?? "").join("");
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error(`${opts.role}: the model returned no JSON`);
    data = JSON.parse(m[0]) as T;
  }
  const inT = r.usage?.inputTokens ?? 0;
  const outT = r.usage?.outputTokens ?? 0;
  const p = PRICE[opts.model] ?? { in: 0, out: 0 };
  return {
    data,
    usage: { role: opts.role, model: opts.model, input_tokens: inT, output_tokens: outT, ms, cost_usd: (inT * p.in + outT * p.out) / 1e6 },
  };
}
