//! Replay the virtual-reserve AMM's existing client against two local sBPF builds.
use litesvm::LiteSVM;
use sha2::{Digest, Sha256};
use solana_account::Account;
use solana_address::Address;
use solana_instruction::{AccountMeta, Instruction};
use solana_instruction_error::InstructionError;
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;
use solana_transaction_error::TransactionError;
use std::{env, fs, process::ExitCode};

fn discriminator(name: &str) -> u64 {
    u64::from_le_bytes(Sha256::digest(name.as_bytes())[..8].try_into().unwrap())
}

fn words(data: [u64; 3]) -> Vec<u8> {
    data.into_iter().flat_map(u64::to_le_bytes).collect()
}

fn compare(old: &[u8], new: &[u8]) -> Result<[u64; 2], String> {
    // Derive the tags from the original Anchor names. Never use the candidate's IDL.
    let [init, x, y, header] = [
        "global:init",
        "global:swap_x_for_y",
        "global:swap_y_for_x",
        "account:Pool",
    ]
    .map(discriminator);
    let [already_initialized, slippage, zero, no_liquidity] = [2013, 6000, 6001, 6002];
    let program = "FCuEXpfr8X3b4RukatCvYejbzgVGbKxFzwvV3rkRfAXy"
        .parse::<Address>()
        .unwrap();
    let pool = Address::new_unique();
    let payer = Keypair::new();
    let mut base = LiteSVM::new();
    base.airdrop(&payer.pubkey(), 1_000_000_000).unwrap();
    let empty = Account {
        lamports: base.minimum_balance_for_rent_exemption(24),
        data: vec![0; 24],
        owner: program,
        ..Account::default()
    };
    base.set_account(pool, empty.clone()).unwrap();
    base.add_program(program, old)
        .map_err(|e| format!("loading original: {e}"))?;
    let transaction = |vm: &LiteSVM, data| {
        let ix = Instruction {
            program_id: program,
            accounts: vec![AccountMeta::new(pool, false)],
            data: words(data),
        };
        Transaction::new(
            &[&payer],
            Message::new(&[ix], Some(&payer.pubkey())),
            vm.latest_blockhash(),
        )
    };

    // Start with an existing user's pool. A candidate must read the original layout.
    let start = [500_000, 500_000];
    let initialize = [init, start[0], start[1]];
    base.send_transaction(transaction(&base, initialize))
        .map_err(|e| format!("original init: {:?}", e.err))?;
    let initial = base.get_account(&pool).unwrap();
    if initial.data != words([header, start[0], start[1]]) {
        return Err("original created an unexpected pool layout".into());
    }
    let mut candidate = base.clone();
    candidate
        .add_program(program, new)
        .map_err(|e| format!("loading candidate: {e}"))?;

    let mut check = |name: &str,
                     args: [u64; 3],
                     error: Option<u32>,
                     reserves: [u64; 2],
                     reset: Option<&Account>| {
        base.expire_blockhash();
        candidate.expire_blockhash();
        let tx = transaction(&base, args);
        let mut cu = [0; 2];
        let mut expected = initial.clone();
        expected.data = words([header, reserves[0], reserves[1]]);
        for (i, (label, vm)) in [("Anchor", &mut base), ("Rattle", &mut candidate)]
            .into_iter()
            .enumerate()
        {
            if let Some(account) = reset {
                vm.set_account(pool, account.clone()).unwrap();
            }
            let (actual, meta) = match vm.send_transaction(tx.clone()) {
                Ok(meta) => (None, meta),
                Err(failed) => match failed.err {
                    TransactionError::InstructionError(0, InstructionError::Custom(code)) => {
                        (Some(code), failed.meta)
                    }
                    err => {
                        eprintln!("{label} logs: {:?}", failed.meta.logs);
                        return Err(format!("{label} failed on {name} {args:?}: {err:?}"));
                    }
                },
            };
            let outcome = |code: Option<u32>| {
                code.map_or_else(|| "success".into(), |c| format!("custom error {c}"))
            };
            if actual != error {
                eprintln!("{label} logs: {:?}", meta.logs);
                return Err(format!(
                    "{label} returned {} on **{name}**. Expected {}. Arguments: `{}, {}`. Instruction tag: `{:016x}` (u64).",
                    outcome(actual), outcome(error), args[1], args[2], args[0]
                ));
            }
            let after = vm.get_account(&pool);
            if after.as_ref() != Some(&expected) {
                eprintln!("{label} logs: {:?}", meta.logs);
                return Err(format!("{label} changed pool incorrectly on {name} {args:?}. Expected {expected:?}, got {after:?}"));
            }
            cu[i] = meta.compute_units_consumed;
        }
        Ok(cu)
    };

    check(
        "exact minimum",
        [x, 1_000, 995],
        None,
        [501_000, 499_005],
        None,
    )?;
    check(
        "minimum above quote",
        [x, 1_000, 996],
        Some(slippage),
        start,
        Some(&initial),
    )?;
    check(
        "minimum below quote",
        [x, 1_000, 994],
        None,
        [501_000, 499_005],
        None,
    )?;
    check("zero input", [x, 0, 0], Some(zero), start, Some(&initial))?;
    check("rounds to zero", [y, 1, 0], Some(no_liquidity), start, None)?;
    check(
        "repeat init",
        initialize,
        Some(already_initialized),
        start,
        None,
    )?;
    check("fresh init", initialize, None, start, Some(&empty))?;

    // The same deterministic trades run on both VMs. Compute the reserves independently.
    let mut reserves = start;
    let mut seed = 42u64;
    let mut totals = [0u64; 2];
    for n in 0..100 {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        let i = n % 2;
        let amount = 1 + seed % (reserves[i] / 10);
        let net = amount - amount * 3 / 1000;
        let out =
            (u128::from(net) * u128::from(reserves[1 - i]) / u128::from(reserves[i] + net)) as u64;
        reserves[i] += amount;
        reserves[1 - i] -= out;
        let cu = check(
            &format!("swap {}", n + 1),
            [[x, y][i], amount, out],
            None,
            reserves,
            None,
        )?;
        totals[0] += cu[0];
        totals[1] += cu[1];
    }
    Ok(totals)
}

fn main() -> ExitCode {
    let args: Vec<_> = env::args().collect();
    let [_, baseline, candidate] = args.as_slice() else {
        eprintln!("usage: draft-compare <original.so> <candidate.so>");
        return ExitCode::FAILURE;
    };
    let (Ok(old), Ok(new)) = (fs::read(baseline), fs::read(candidate)) else {
        eprintln!("Both .so files must be readable");
        return ExitCode::FAILURE;
    };
    let result = compare(&old, &new);
    match &result {
        Ok([before, after]) => {
            println!(
                "**Passed** · All 100 swaps matched. The full pool matched after every trade.\n"
            );
            println!("Both builds accepted 994 and 995 and rejected 996. Initialization and the tested errors matched.\n");
            println!("| Local replay | Anchor | Rattle |\n| --- | ---: | ---: |");
            println!("| Program bytes | {} | {} |", old.len(), new.len());
            println!(
                "| Mean CU per swap | {:.2} | {:.2} |",
                *before as f64 / 100.,
                *after as f64 / 100.
            );
        }
        Err(error) => println!("**Failed** · {error}"),
    }
    println!("\n<details><summary>Build hashes (SHA-256)</summary>\n");
    println!("- Anchor `{:x}`", Sha256::digest(&old));
    println!("- Rattle `{:x}`\n\n</details>\n", Sha256::digest(&new));
    if result.is_ok() {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}
