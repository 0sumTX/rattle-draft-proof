# From Rattle source to Solana devnet.
**No wallet. No faucet. No local Rust toolchain.**

![Rattle × 0tx.draft — snake artwork placeholder](assets/rattle-draft.svg)

A Node.js client gets Rattle’s constant-product AMM, compiles it remotely and asks Draft to deploy it. A separate check reads finalized Solana accounts directly and compares every executable byte. The example updates virtual reserves. It moves no real tokens.

**Verified on 20 December 2026** · [7,992 bytes matched](evidence/original/results.md) · zero padding bytes · deployment slot **535013541**.

| Live run | Elapsed | Outcome |
|---|---:|---|
| [Recompile and verify the existing program](evidence/original/proof.json) | 5.394 s | Finalized bytes, Rattle verification, funding and fees matched |
| [Fresh deployment attempt](evidence/attempt-1/proof.json) | 2.845 s | Draft refused reservation with `ip_daily_limit`. No lease or upload |

**No successful end-to-end time was measured.** The original 13-second figure has no supporting timing trace. The [Codex transcript](evidence/agent.json) covers these two script invocations only. It establishes neither the original deployer’s identity nor a successful autonomous deployment.

[Draft preview](https://0tx.io/draft/p/EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1) · [Explorer](https://explorer.solana.com/address/EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1?cluster=devnet) · [Deployment transaction](https://explorer.solana.com/tx/UVEojT3e8S3TAEQUqwozhJHBMuBzftoYV5mBbJAghaTGnz3C8XSAPm84FWPSV9iQ6XdtzHaaRR8CJFFfYoDuxXe?cluster=devnet) · [Offline evidence](evidence/README.md)

## Run it

Use Node.js 24 and npm in the repository root. No keys, environment variables, SOL, paid RPC, Rust, Anchor or Solana CLI required.

```sh
npm ci
npm test            # offline checks and simulated deployment
npm run verify      # read-only recompile and live verification
```

**Create one new, public devnet lease** from a clean checkout with one command.

```sh
npm ci && npm run reproduce
```

Already installed? Run `npm run reproduce` once. It checks the source and binary pins, devnet genesis, free pricing, upload limit and pool availability before requesting a lease. [Draft limits](https://0tx.io/draft/v1/info) apply even with open pool slots. The client never retries a reservation or pays. It polls status every two seconds and discards the upload credential. There is no local upgrade or early-close capability. An interrupted run can still leave a lease.

Each run writes a new `runs/<UTC>-<mode>/` with timings, artifacts and sanitized transcripts, including on service refusal. Failed checks exit nonzero. To recheck a completed initial deployment, use the two **public** identifiers printed at reservation.

```sh
npm run verify -- PROGRAM_ID LEASE_ID
```

## Who does what

```text
Node client ── get_example → compile_rattle ────── Rattle MCP
            ├─ reserve → upload → poll ─────────── Draft MCP → Solana devnet
            ├─ finalized accounts + transactions ─ public devnet RPC
            └─ verify_program(source, address) ─── Rattle MCP
```

[Rattle MCP](https://www.rattlesolana.xyz/agents) supplies the source, compiles with version 0.2.0 and verifies the source against deployed code. Its [browser compiler](https://www.rattlesolana.xyz/compiler) supports wallet-based deployment. The MCP server does not sign deployments. The example reads its program ID at runtime, so compilation can precede reservation.

[Draft](https://0tx.io/draft) reserves the ID, funds and signs deployment, manages the lease and retains upgrade authority. Only the binary, size and digest go to Draft alongside the lease credentials. [Draft MCP](https://0tx.io/mcp) accepts inline uploads up to 256 KiB. The [lease documentation](https://0tx.io/draft/llms.txt) describes polling and rent recovery.

## Check the bytes independently

| Evidence | Original deployment |
|---|---|
| Program | `EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1` |
| ProgramData | `CDZojPxYsMfQ81iGFgpqxryFTiEr8xo8X93qXG1qhJJJ` |
| SHA-256 | `ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc` |
| Lease expiry reported by Draft | 2026-12-27 03:55:58 UTC |

The [verifier](src/proof.ts) derives the ProgramData PDA from the Program address and upgradeable loader. One [finalized RPC read](https://solana.com/docs/rpc/http/getmultipleaccounts) retrieves both accounts. It checks both owners, executable flags, the 36-byte Program record and its pointer. The 45-byte ProgramData header contains the state tag, little-endian slot and optional authority. The next 7,992 bytes must equal the compiled file. Any extra allocation must be all zeros.

For a separate byte comparison using only Node, [run the short RPC check](evidence/README.md#independent-byte-check). Live state can change after an upgrade. After closure, `npm test` still checks the [captured accounts and transactions](evidence/original/rpc.json) against the saved artifacts. These snapshots rely on the RPC and recorder. The remote compiler is also trusted. Byte equality establishes neither economic correctness nor formal verification of the AMM.

## Rent and fees

| Original deployment | Lamports |
|---|---:|
| Draft reported rent fronted | 21,447,175 |
| Finalized funding of Program + ProgramData | 422,300 + 21,024,875 |
| Devnet rent estimate at verification | 21,447,175 |
| Fees across ten transactions | 60,000 |

Draft fronted **0.021447175 devnet SOL**. Rent is refundable to Draft’s pool on closure. Transaction fees are spent. The [funding check](src/rpc.ts) reads the deploy transaction’s balances, verifies the staging buffer writes and sums actual fees for setup, eight writes and deployment.

## Equivalent AMMs

[RattleSolana’s benchmark](https://github.com/RattleSolana/rattlec/tree/109dccc01e11351735b1d96b33fba8f4c6960118/benchmarks) targets sBPF v3 and compares outcomes, logged numbers and state in LiteSVM. The suite covers 113 calls across three programs, including AMM initialization, error cases and 100 randomized swaps. Anchor uses a different ABI. Compute units below are upstream means per swap, including logging.

| Implementation | Published bytes | Published CU | Measured Rattle size reduction |
|---|---:|---:|---:|
| Rattle | 7,992 | 545 | — |
| Pinocchio Rust | 12,104 | 743 | 33.97% |
| Native Rust | 19,344 | 1,111 | 58.68% |
| Anchor | 102,616 | 2,100 | 92.21% |

Only the Rattle build was reproduced here. [Code](src/report.ts) calculates each reduction as `100 × (1 − compiled bytes / published bytes)`. Upstream rent covers ProgramData alone. See [source, license and exact commits](evidence/upstream/README.md) for the difference between the published benchmark compiler and the MCP release.

## Review and CI

The [workflow](.github/workflows/proof.yml) installs locked dependencies, type-checks, runs offline tests and scans for secrets. Manual dispatch adds read-only verification for a supplied program and lease. No CI job requests a lease. To check the staged contents before each local commit, run `git config core.hooksPath .githooks`.
