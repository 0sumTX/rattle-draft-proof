# From Rattle source to Solana devnet.
**No wallet. No faucet. No local Rust toolchain.**

![Rattle × 0tx.draft](assets/rattle-draft.svg)

Codex ran one Node.js command that compiled a constant-product AMM with Rattle MCP, deployed it through 0tx.draft MCP and verified all **7,992 bytes** against finalized Solana devnet data. Draft provided the wallet and devnet SOL. The caller supplied neither.

[Live preview](https://0tx.io/draft/p/ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL) · [Solana Explorer](https://explorer.solana.com/address/ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL?cluster=devnet) · [Deploy transaction](https://explorer.solana.com/tx/59VsLir71eDnQuLorJjN16be22VV2DFcAoN1A7R75XkWr7bc5ZdaW5HBHfzdtDTyP2X2cp2BDSL4xqv8vinxFuYy?cluster=devnet) · [Proof JSON](evidence/benchmark/proof.json) · [Agent transcript](evidence/benchmark/agent.json)

## Measured on 20 December 2026

| One fresh deployment | Result |
|---|---:|
| **Automated workflow** | **14.677003 s** |
| Rattle 0.2.0 compilation | 155.830 ms |
| Draft deployment confirmation, including polling | 8.644487 s |
| Finalized RPC byte comparison | 7,992 matched · 0 padding bytes |
| Rattle source verification · Draft deployment verification | Both passed |
| Deployment slot | 535023977 |
| Refundable rent fronted by Draft | 0.021447175 devnet SOL |
| Fees paid by Draft across 10 transactions | 0.000060000 devnet SOL |

The [stage timings](evidence/benchmark/results.md) cover MCP initialization through checks of buffer writes and fees. The enclosing npm command took 14.777 s. Both exclude AI inference and human interaction. This is one observation. The [earlier checks and rate-limited attempts](evidence/README.md) are recorded separately.

## Verify or reproduce

Use Node.js 24 and npm from the repository root. No API keys, Rust, Anchor CLI or Solana CLI are required.

```sh
npm ci
npm test            # replay the evidence offline
npm run verify      # recompile and verify the live program, read-only
```

To **create one new public devnet lease**, run this from a clean checkout.

```sh
npm ci && npm run reproduce
```

The client checks source and binary pins, the devnet genesis hash, tool availability, free pricing and [Draft capacity](https://0tx.io/draft/v1/info). Per-IP caps still apply. It requests one lease, uploads once and polls at two-second intervals. It never pays or retries a reservation. The upload credential stays in memory. An interrupted run may leave a lease active until expiry.

Each run writes a new directory under `runs/`. To check a different initial deployment, use `npm run verify -- PROGRAM_ID LEASE_ID` with its public identifiers.

## What the three checks establish

```text
Node ── get_example → compile_rattle ───────── Rattle MCP
     ├─ reserve → upload → poll ───────────── Draft MCP → devnet
     ├─ finalized accounts + transactions ── public Solana RPC
     ├─ verify_program(source, address) ───── Rattle MCP
     └─ draft_verify(id) ──────────────────── Draft MCP
```

1. **Independent RPC.** The [client](src/proof.ts) derives the ProgramData address and reads both loader accounts in one finalized snapshot. It validates their owners, flags, pointer and headers, compares the executable byte for byte and checks any remaining allocation for nonzero data.
2. **[Rattle MCP](https://www.rattlesolana.xyz/agents).** Rattle compiles the source and verifies it against the deployed program. The client checks the compiler, program, slot, authority and allocation. Rattle MCP does not sign deployments. Its [browser compiler](https://www.rattlesolana.xyz/compiler) supports wallet-based deployment.
3. **[Draft MCP](https://0tx.io/mcp).** [Draft](https://0tx.io/draft/llms.txt) funds and signs deployment and manages the lease. The client requires a positive inner verdict at finalized commitment. Both of Draft’s hashes, both byte counts, padding check and deployment identity must agree with the independent comparison.

## Inspect the deployment

| Field | Value |
|---|---|
| Program | `ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL` |
| ProgramData | `5ku5UNcS7EMoQ48ZwG4xZz5uE4CsRtP8XxMBcMUhtBEi` |
| Executable SHA-256 | `ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc` |
| Scheduled lease expiry | 27 December 2026 at 04:37:38 UTC |

[Check the bytes with Node alone](evidence/README.md#independent-byte-check) or inspect the [source](evidence/benchmark/amm.rt), [binary](evidence/benchmark/amm.so), [MCP calls](evidence/benchmark/mcp.json), [RPC responses](evidence/benchmark/rpc.json), [transaction signatures](evidence/benchmark/transactions.json) and [checksums](evidence/benchmark/SHA256SUMS).

0tx retains upgrade authority. Rent returns to its pool on closure. Fees are spent. Live checks depend on the lease, RPC history and remote services. The saved evidence remains replayable after expiry and relies on the recorder, compiler and RPC. This sample updates virtual reserves and moves no real tokens. Byte equality establishes neither economic correctness nor formal verification.

## Can the existing Anchor client still swap?

[Draft Compare](migration/README.md) replays the same transactions against an Anchor AMM and a Rattle candidate in LiteSVM. The first swap requests exactly the quoted 995 units. This separate experiment builds both programs from source and leaves the archived devnet evidence above unchanged.

## Equivalent AMMs

[RattleSolana’s published benchmarks](https://github.com/RattleSolana/rattlec/tree/109dccc01e11351735b1d96b33fba8f4c6960118/benchmarks) compare sBPF v3 implementations in LiteSVM. The suite checks outcomes, logged numbers and state across 113 calls for three programs, including 100 randomized AMM swaps. Anchor uses a different ABI.

| Implementation | Published bytes | Published mean swap CU | Rattle size reduction |
|---|---:|---:|---:|
| Rattle | 7,992 | 545 | — |
| Pinocchio Rust | 12,104 | 743 | 33.97% |
| Native Rust | 19,344 | 1,111 | 58.68% |
| Anchor | 102,616 | 2,100 | 92.21% |

The devnet run above reproduced only the Rattle build. [Code](src/report.ts) calculates `100 × (1 − measured Rattle bytes / published comparison bytes)`. Upstream rent covers ProgramData alone. The [source, license and exact commits](evidence/upstream/README.md) credit RattleSolana and distinguish the published benchmark compiler from the MCP release.

[CI](.github/workflows/proof.yml) runs offline tests after installing locked dependencies. Manual dispatch adds read-only live verification. Neither job requests a lease. Enable the local staged secret scan with `git config core.hooksPath .githooks`.
