# The colour minimum

Can a cheaper pack cost more? For **36 red clips and 12 blue clips**, Maple charges CNY 8.40 per sleeve, Willow charges CNY 12.00, and each sleeve contains 12. Maple requires 48 **of each colour**. Willow allows 48 **total**. The order costs CNY 67.20 at Maple and CNY 48.00 at Willow. A third quote could change the decision. Its minimum is ambiguous.

[Open the three worked cases](review.html) locally or [inspect the inputs](cards/). All four Chinese and English cards are fictional. This is an offline exercise in procurement evidence for a local agent. No supplier, purchase, shipping cost or tax is implied.

## Run

Tested on Windows with Node 24.15.0 and npm. Only dependency installation needs network access. The five calculation tests can also run without npm using `node --test compare.test.mjs`.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
node replay.mjs 36 12 0
```

The last command takes red pieces, blue pieces and the maximum **total** extra pieces. Each input is an integer from 0 to 1,000,000. Request at least one piece. There are two colours, a single supplier per order, one sleeve size per quote, constant prices and no split sleeves. Missing scope always triggers a question. Hypothetical outcomes never enter the ranking. Ties remain visible.

| Red + blue | Spare cap | Best eligible option | Reason |
| --- | ---: | --- | --- |
| 36 + 12 | 48 | Willow · CNY 48.00 | A shared minimum avoids 48 unwanted clips. |
| 48 + 48 | 0 | Maple · CNY 67.20 | Both colours now reach their own minimum. |
| 13 + 35 | 0 | None | Even the mixed order requires 24 red and 36 blue. |

## What a host can reproduce

1. `replay.mjs` stages only the four named Markdown files. Box 0.1.2 builds and exports a files-only image in a temporary folder. Skills, memory and transcripts have empty roots. The archive and rebuild must match byte for byte.
2. MCP 0.2.4 mounts [the pinned image](proof/files.v5) on stdio. Each phrase must find exactly one card. The host reads the entire object with `knolo_get` and checks its path and text against the source before using its DATA line. The quote inputs come from these reads.
3. CLI 6.2.11 exports four fresh redacted search receipts. The host verifies and cites both the fresh and archived bundles. It checks the result IDs against the retrieved cards and compares archived verification outputs. New run times and receipt IDs may differ. The archived ID for each query stays in [scenarios.json](proof/scenarios.json).
4. `compare.mjs` computes in integer fen. A separate test enumerates all allowed sleeve pairs for 29,760 combinations of demand, spare cap and supplier. The test covers the two known scopes. The ambiguous supplier stays on hold.

The query receipts check retrieval integrity. They do not certify the supplier's terms, the arithmetic, the later full read or the final choice. The local host performs those additional comparisons. Inspect one archived ambiguity case directly with the installed CLI.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/reed.bundle.json --pack proof/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/reed.bundle.json --pack proof/files.v5
```

| Card | Search | Receipt | Results |
| --- | --- | --- | --- |
| [policy](cards/policy.md) | "pooled shortfall" | [bundle](proof/policy.bundle.json) | [verify](proof/policy.verify.json) · [cite](proof/policy.cite.json) |
| [maple](cards/maple.md) | "each requested colour" | [bundle](proof/maple.bundle.json) | [verify](proof/maple.verify.json) · [cite](proof/maple.cite.json) |
| [willow](cards/willow.md) | "mixed colours" | [bundle](proof/willow.bundle.json) | [verify](proof/willow.verify.json) · [cite](proof/willow.cite.json) |
| [reed](cards/reed.md) | "written clarification" | [bundle](proof/reed.bundle.json) | [verify](proof/reed.verify.json) · [cite](proof/reed.cite.json) |

```text
sha256     5eb1a9be0c62e6bde4d6567c41fbc3f8dd4613a2803194bcf0e2be27f91a2e56
stateRoot  sha256-e3ff3275d3c16e7214a589ea49a1354d4b9735a406385e88de80deb814fdf3b4
```

License [Apache-2.0](LICENSE). OpenAI Codex generated the synthetic cards, software, tests and documentation and ran the local verification. This repository contains no customer orders.
