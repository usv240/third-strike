# content

Site copy and figures that pages import.

- `stats.ts`: every figure on Proof and Learn. Each block names the script in `pipeline/analysis` that prints it.
- `debate-eval.json`: the second-opinion test for the prompt the test last ran (debate-v3), from `pipeline/eval`.
- `debate-eval-v1.json`, `debate-eval-v2.json`: the same test on the two earlier prompts. Proof shows all three side by side, so the change from each prompt to the next stays visible.
- `proof-samples.json`: the 20 random flagged groups in "Try it yourself", from `pipeline/eval/proof_samples.py`.
- `info.ts`: the text behind every "i" button. `reference.ts`: the glossary and sources. `peers.ts`, `sample.ts`: peer rates and the made-up sample group.
