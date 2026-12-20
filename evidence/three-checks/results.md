# Devnet verify · passed

**5849.729 ms** from 2026-12-20T04:26:22.913Z to 2026-12-20T04:26:28.763Z.
Client elapsed time includes network waits and polling. It excludes process startup, writing this report, model inference and human interaction.

| Stage | Start offset (ms) | Duration (ms) |
|---|---:|---:|
| Rattle MCP initialization and discovery | 3.002 | 848.558 |
| Draft MCP initialization and discovery | 851.566 | 934.796 |
| AMM source retrieval | 1786.367 | 301.28 |
| Remote compilation | 2087.661 | 112.281 |
| Devnet genesis | 2199.95 | 429.616 |
| Draft preflight | 2629.573 | 560.853 |
| Existing lease status | 3190.432 | 162.112 |
| Finalized RPC verification | 3352.55 | 102.808 |
| Rattle MCP source verification | 3455.373 | 357.762 |
| Draft MCP deployment verification | 3813.142 | 205.157 |
| Deployment transaction and funding | 4018.306 | 96.745 |
| Current rent estimate | 4115.059 | 209.618 |
| Buffer writes and fees | 4324.69 | 1523.565 |

## Verification

- Independent finalized RPC byte comparison · passed
- Rattle MCP source verification · passed
- Draft MCP deployment verification · passed

## Evidence

- [EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1](https://explorer.solana.com/address/EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1?cluster=devnet) · [Draft preview](https://0tx.io/draft/p/EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1) · lease expires 2026-12-27T03:55:58.162Z
- Source SHA-256 55f68d20681c43161ce5870ea74ae2e7d0d0927a5b8564a14334c4c617b833fd
- Rattle 0.2.0 compiled 7992 bytes · SHA-256 ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc
- Finalized ProgramData CDZojPxYsMfQ81iGFgpqxryFTiEr8xo8X93qXG1qhJJJ at context slot 535021147
- Deployed slot 535013541 · upgrade authority BwN9CVUyyQoxtHzm21bzjLxJHzLTpmebbRiLRCD26Rgm
- All 7992 bytes match · 0 trailing bytes · no nonzero padding
- [Deployment transaction](https://explorer.solana.com/tx/UVEojT3e8S3TAEQUqwozhJHBMuBzftoYV5mBbJAghaTGnz3C8XSAPm84FWPSV9iQ6XdtzHaaRR8CJFFfYoDuxXe?cluster=devnet) · block time 2026-12-20T03:56:03.000Z
- Draft reported 0.021447175 devnet SOL · on-chain funding 422300 + 21024875 = 21447175 lamports (Program + ProgramData)
- RPC rent estimate at run time 21447175 lamports for both accounts
- Fees across 10 transactions · setup 10000 + writes 40000 + deploy 10000 = 60000 lamports
- Draft reported verified at finalized · expected 7992 bytes · allocated 7992 bytes · zero padding check true · on-chain SHA-256 ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc

## Published upstream AMM results

Reductions compare this run’s compiled size with each published size. CU and other builds were not reproduced.

| Implementation | Bytes | Mean swap CU | ProgramData rent (lamports) | Size reduction |
|---|---:|---:|---:|---:|
| Rattle (rattle-svm) | 7992 | 545 | 21024875 | 0% |
| Anchor | 102616 | 2100 | 264681675 | 92.21% |
| Rust (solana-program) | 19344 | 1111 | 50256275 | 58.68% |
| Rust (pinocchio, no_std) | 12104 | 743 | 31613275 | 33.97% |
