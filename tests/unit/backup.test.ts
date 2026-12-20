import { describe, expect, it, vi } from "vitest";

// The Bedrock client is replaced: the first model fails, the second answers through the forced tool call.
const calls: string[] = [];
vi.mock("@aws-sdk/client-bedrock-runtime", () => ({
  BedrockRuntimeClient: class {
    async send(cmd: { input: { modelId: string } }) {
      calls.push(cmd.input.modelId);
      if (cmd.input.modelId === "model-a") throw Object.assign(new Error("busy"), { name: "ServiceUnavailableException" });
      return { output: { message: { content: [{ toolUse: { input: { ok: true } } }] } }, usage: { inputTokens: 10, outputTokens: 5 } };
    }
  },
  ConverseCommand: class {
    constructor(public input: unknown) {}
  },
}));

describe("a backup model", () => {
  it("answers when the first model fails, and the run says so", async () => {
    const { converseJson } = await import("@/lib/ai/bedrock");
    calls.length = 0;
    const r = await converseJson<{ ok: boolean }>({ role: "referee", model: "model-a", backup: "model-b", system: "s", user: "u", schema: {} });
    expect(calls).toEqual(["model-a", "model-b"]);
    expect(r.data.ok).toBe(true);
    expect(r.usage.model).toBe("model-b");
    expect(r.usage.backup).toBe(true);
  });
  it("lets the error through when there is no backup", async () => {
    const { converseJson } = await import("@/lib/ai/bedrock");
    await expect(converseJson({ role: "referee", model: "model-a", system: "s", user: "u", schema: {} })).rejects.toThrow("busy");
  });
  it("needs no backup when the first model answers", async () => {
    const { converseJson } = await import("@/lib/ai/bedrock");
    calls.length = 0;
    const r = await converseJson<{ ok: boolean }>({ role: "side", model: "model-b", backup: "model-a", system: "s", user: "u", schema: {} });
    expect(calls).toEqual(["model-b"]);
    expect(r.usage.backup).toBeUndefined();
  });
});
