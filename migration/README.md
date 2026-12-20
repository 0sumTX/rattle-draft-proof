# Can the existing Anchor client still swap?

A user offers 1,000 units. The pool quotes 995. The user wants at least 995.

The Anchor program accepts the swap. Can a Rattle rewrite accept the **same transaction** against the **existing pool**?

## Run the check

From the repo root, run the following on a machine with Rust, `cargo-build-sbf`, Bash, curl, tar and shasum.

```sh
./migration/replay.sh
```

[Draft Compare](src/main.rs) prints a Markdown report with both binary hashes. The first unexpected outcome, error code or account change fails the job and prints the logs. The [workflow](../.github/workflows/compare.yml) writes the report to the GitHub Actions summary even on a mismatch.

## What stays fixed

The [build script](replay.sh) checks the archive digest and builds the [Anchor benchmark](https://github.com/RattleSolana/rattlec/blob/f8f0eee584b57490a6821973b0a8f91bdc2fa01c/benchmarks/programs/anchor/amm/src/lib.rs) and rattlec from the same v0.4.0 source tree. The candidate is [amm.rt](amm.rt). The client derives instruction tags from the original Anchor names. It never reads a replacement IDL.

1. Initialize an Anchor pool with 500,000 units on each side. Clone the VM and load the Rattle binary at the same address in the copy.
2. Submit one transaction to both VMs. Test minimums of 995, 996 and 994 from the same starting reserves. Check zero input, output rounded to zero and repeated initialization, including the error numbers and unchanged account.
3. Start a fresh pool in each VM. Replay 100 swaps in alternating directions. After each swap, check the full pool against independently calculated reserves. Report the mean compute units for these 100 swaps only.

## Why the first version fails

The [stock Rattle benchmark](https://github.com/RattleSolana/rattlec/blob/f8f0eee584b57490a6821973b0a8f91bdc2fa01c/examples/amm.rt) dispatches on a little-endian integer. The Anchor client sends eight bytes derived from the instruction name. The first swap reaches the unknown-instruction branch before the price check. Preserving the old client also requires the pool header and the error numbers it expects.

This example uses a handwritten Rattle entrypoint. [Rattler's generated instruction handlers](https://github.com/RattleSolana/Rattler/blob/398be33953f8d4a4028fc7d12a310d4cb45351df/docs/coming-from-anchor.md#instructions) use one-byte tags. Exporting an IDL for new clients is separate from preserving an existing client's encoding.

The test uses virtual reserves and local LiteSVM transactions. It exercises selected behaviors of this example only. It does not transfer tokens, submit a devnet upgrade, prove equivalence or assess security. The [earlier devnet deployment](../README.md) uses a different binary.

The original AMMs are by RattleSolana contributors under [Apache-2.0](../evidence/upstream/LICENSE). [Original Rattle source](../evidence/upstream/amm.rt) · [Replay workflow](../.github/workflows/compare.yml)
