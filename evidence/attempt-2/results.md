# Devnet reproduce · failed

**2596.301 ms** from 2026-12-20T04:29:20.331Z to 2026-12-20T04:29:22.929Z.
Client elapsed time includes network waits and polling. It excludes process startup, writing this report, model inference and human interaction.

Failure in Reservation — draft_reserve refused (ip_daily_limit) · next available 2026-12-21T02:59:46.048Z

| Stage | Start offset (ms) | Duration (ms) |
|---|---:|---:|
| Rattle MCP initialization and discovery | 2.55 | 664.873 |
| Draft MCP initialization and discovery | 667.429 | 744.637 |
| AMM source retrieval | 1412.072 | 209.729 |
| Remote compilation | 1621.813 | 118.673 |
| Devnet genesis | 1740.509 | 327.631 |
| Draft preflight | 2068.148 | 369.623 |
| Reservation (failed) | 2437.791 | 154.065 |

## Verification

- Independent finalized RPC byte comparison · not run
- Rattle MCP source verification · not run
- Draft MCP deployment verification · not run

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
