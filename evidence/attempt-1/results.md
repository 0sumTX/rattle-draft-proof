# Devnet reproduce · failed

**2845.164 ms** from 2026-12-20T04:18:10.034Z to 2026-12-20T04:18:12.880Z.
Client elapsed time includes network waits and polling. It excludes process startup, writing this report, model inference and human interaction.

Failure in Reservation — draft_reserve refused (ip_daily_limit)

| Stage | Start offset (ms) | Duration (ms) |
|---|---:|---:|
| Rattle MCP initialization and discovery | 2.498 | 629.16 |
| Draft MCP initialization and discovery | 631.665 | 977.539 |
| AMM source retrieval | 1609.208 | 274.745 |
| Remote compilation | 1883.962 | 109.948 |
| Devnet genesis | 1993.919 | 305.016 |
| Draft preflight | 2298.946 | 357.663 |
| Reservation (failed) | 2656.614 | 186.603 |

## Evidence

- Source SHA-256 55f68d20681c43161ce5870ea74ae2e7d0d0927a5b8564a14334c4c617b833fd
- Rattle 0.2.0 compiled 7992 bytes · SHA-256 ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc

## Published upstream AMM results

Reductions compare this run’s compiled size with each published size. CU and other builds were not reproduced.

| Implementation | Bytes | Mean swap CU | ProgramData rent (lamports) | Size reduction |
|---|---:|---:|---:|---:|
| Rattle (rattle-svm) | 7992 | 545 | 21024875 | 0% |
| Anchor | 102616 | 2100 | 264681675 | 92.21% |
| Rust (solana-program) | 19344 | 1111 | 50256275 | 58.68% |
| Rust (pinocchio, no_std) | 12104 | 743 | 31613275 | 33.97% |
