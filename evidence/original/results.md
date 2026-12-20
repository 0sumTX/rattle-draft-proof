# Devnet verify · passed

**5394.273 ms** from 2026-12-20T04:17:39.685Z to 2026-12-20T04:17:45.080Z.
Client elapsed time includes network waits and polling. It excludes process startup, writing this report, model inference and human interaction.

| Stage | Start offset (ms) | Duration (ms) |
|---|---:|---:|
| Rattle MCP initialization and discovery | 2.668 | 780.152 |
| Draft MCP initialization and discovery | 782.822 | 973.421 |
| AMM source retrieval | 1756.248 | 225.852 |
| Remote compilation | 1982.105 | 125.389 |
| Devnet genesis | 2107.5 | 298.117 |
| Draft preflight | 2405.627 | 304.464 |
| Existing lease status | 2710.096 | 147.962 |
| Finalized RPC verification | 2858.063 | 110.459 |
| Rattle source verification | 2968.531 | 355.916 |
| Deployment transaction and funding | 3324.456 | 225.907 |
| Current rent estimate | 3550.368 | 196.891 |
| Buffer writes and fees | 3747.27 | 1644.754 |

## Evidence

- [EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1](https://explorer.solana.com/address/EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1?cluster=devnet) · [Draft preview](https://0tx.io/draft/p/EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1) · lease expires 2026-12-27T03:55:58.162Z
- Source SHA-256 55f68d20681c43161ce5870ea74ae2e7d0d0927a5b8564a14334c4c617b833fd
- Rattle 0.2.0 compiled 7992 bytes · SHA-256 ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc
- Finalized ProgramData CDZojPxYsMfQ81iGFgpqxryFTiEr8xo8X93qXG1qhJJJ at context slot 535018969
- Deployed slot 535013541 · upgrade authority BwN9CVUyyQoxtHzm21bzjLxJHzLTpmebbRiLRCD26Rgm
- All 7992 bytes match · 0 trailing bytes · no nonzero padding
- [Deployment transaction](https://explorer.solana.com/tx/UVEojT3e8S3TAEQUqwozhJHBMuBzftoYV5mBbJAghaTGnz3C8XSAPm84FWPSV9iQ6XdtzHaaRR8CJFFfYoDuxXe?cluster=devnet) · block time 2026-12-20T03:56:03.000Z
- Draft reported 0.021447175 devnet SOL · on-chain funding 422300 + 21024875 = 21447175 lamports (Program + ProgramData)
- RPC rent estimate at run time 21447175 lamports for both accounts
- Fees across 10 transactions · setup 10000 + writes 40000 + deploy 10000 = 60000 lamports
- Rattle source verification passed

## Published upstream AMM results

Reductions compare this run’s compiled size with each published size. CU and other builds were not reproduced.

| Implementation | Bytes | Mean swap CU | ProgramData rent (lamports) | Size reduction |
|---|---:|---:|---:|---:|
| Rattle (rattle-svm) | 7992 | 545 | 21024875 | 0% |
| Anchor | 102616 | 2100 | 264681675 | 92.21% |
| Rust (solana-program) | 19344 | 1111 | 50256275 | 58.68% |
| Rust (pinocchio, no_std) | 12104 | 743 | 31613275 | 33.97% |
