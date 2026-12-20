# Devnet reproduce · passed

**14677.003 ms** from 2026-12-20T04:37:35.550Z to 2026-12-20T04:37:50.228Z.
Client elapsed time includes network waits and polling. It excludes process startup, writing this report, model inference and human interaction.

| Stage | Start offset (ms) | Duration (ms) |
|---|---:|---:|
| Rattle MCP initialization and discovery | 2.788 | 689.374 |
| Draft MCP initialization and discovery | 692.167 | 644.161 |
| AMM source retrieval | 1336.333 | 263.403 |
| Remote compilation | 1599.743 | 155.83 |
| Devnet genesis | 1755.579 | 333.437 |
| Draft preflight | 2089.028 | 294.434 |
| Reservation | 2383.466 | 197.705 |
| Upload | 2581.564 | 433.969 |
| Deployment confirmation | 3015.537 | 8644.487 |
| Finalized RPC verification | 11660.032 | 282.699 |
| Rattle MCP source verification | 11942.743 | 596.132 |
| Draft MCP deployment verification | 12538.879 | 200.947 |
| Deployment transaction and funding | 12739.83 | 158.639 |
| Current rent estimate | 12898.472 | 189.445 |
| Buffer writes and fees | 13087.929 | 1587.758 |

## Verification

- Independent finalized RPC byte comparison · passed
- Rattle MCP source verification · passed
- Draft MCP deployment verification · passed

## Evidence

- [ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL](https://explorer.solana.com/address/ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL?cluster=devnet) · [Draft preview](https://0tx.io/draft/p/ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL) · lease expires 2026-12-27T04:37:38.185Z
- Source SHA-256 55f68d20681c43161ce5870ea74ae2e7d0d0927a5b8564a14334c4c617b833fd
- Rattle 0.2.0 compiled 7992 bytes · SHA-256 ef0286f50069300b4e07eb871b1927e853287a743e083daa769f755b7efb3efc
- Finalized ProgramData 5ku5UNcS7EMoQ48ZwG4xZz5uE4CsRtP8XxMBcMUhtBEi at context slot 535023987
- Deployed slot 535023977 · upgrade authority BwN9CVUyyQoxtHzm21bzjLxJHzLTpmebbRiLRCD26Rgm
- All 7992 bytes match · 0 trailing bytes · no nonzero padding
- [Deployment transaction](https://explorer.solana.com/tx/59VsLir71eDnQuLorJjN16be22VV2DFcAoN1A7R75XkWr7bc5ZdaW5HBHfzdtDTyP2X2cp2BDSL4xqv8vinxFuYy?cluster=devnet) · block time 2026-12-20T04:37:43.000Z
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
