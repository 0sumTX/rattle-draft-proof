import { createHash } from 'node:crypto'
import { address, getAddressDecoder, getAddressEncoder, getProgramDerivedAddress } from '@solana/addresses'
import { z } from 'zod'

export const LOADER = address('BPFLoaderUpgradeab1e11111111111111111111111')
export const DEVNET = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
export const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')
export const elapsed = (start: number, end: number) => Number((end - start).toFixed(3))
export const reduction = (size: number, baseline: number) => Number((100 * (1 - size / baseline)).toFixed(2))

// Only locally constructed messages may enter public transcripts.
export class Failure extends Error {}
export function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Failure(reason)
}

export const info = z.object({
  network: z.string(), free: z.boolean(), paused: z.boolean(), price_usdc: z.string(),
  pool: z.object({ in_stock: z.boolean(), available_slots: z.int(), wallet: z.string().optional() }),
  limits: z.object({ max_bytes: z.int(), lease_days: z.int().optional(), per_ip_active: z.int().optional(),
    free_per_ip_per_day: z.int().optional() })
})

export function requireFree(service: z.infer<typeof info>, size: number) {
  check(service.network === 'solana-devnet' && service.free && service.price_usdc === '0.00',
    'Draft is not free on devnet')
  check(!service.paused && service.pool.in_stock && service.pool.available_slots > 0, 'Draft unavailable')
  check(size > 0 && size <= Math.min(256 * 1024, service.limits.max_bytes), 'Outside MCP upload limits')
}

export function checkArtifact(binary: Buffer, program: { bytes: number, sha256: string }) {
  check(binary.length === program.bytes && sha256(binary) === program.sha256, 'Compiler size or digest mismatch')
  check(binary.length >= 64 && binary.subarray(0, 6).equals(Buffer.from('7f454c460201', 'hex'))
    && binary.readUInt16LE(18) === 247 && binary.readUInt32LE(48) === 3, 'Expected an sBPF v3 ELF')
}

export async function programDataAddress(id: string) {
  const [pda] = await getProgramDerivedAddress({
    programAddress: LOADER, seeds: [getAddressEncoder().encode(address(id))]
  })
  return pda
}

export const account = z.object({
  owner: z.string(), executable: z.boolean(), lamports: z.int().nonnegative(), space: z.int(),
  data: z.tuple([z.base64(), z.literal('base64')])
})

export async function checkAccounts(id: string, accounts: (z.infer<typeof account> | null)[], binary: Buffer) {
  const [program, data] = accounts
  check(program && data, 'Program or ProgramData missing or expired')
  check(program.owner === LOADER && data.owner === LOADER, 'Invalid account owner')
  check(program.executable && !data.executable, 'Invalid executable flags')
  const pointer = Buffer.from(program.data[0], 'base64')
  check(pointer.length === 36 && program.space === 36 && pointer.readUInt32LE() === 2, 'Invalid Program state')
  const programData = getAddressDecoder().decode(pointer.subarray(4))
  check(programData === await programDataAddress(id), 'Wrong ProgramData address')
  const raw = Buffer.from(data.data[0], 'base64')
  check(raw.length === data.space && raw.length >= 45 && raw.readUInt32LE() === 3, 'Invalid ProgramData state')
  const slot = Number(raw.readBigUInt64LE(4))
  check(Number.isSafeInteger(slot) && slot > 0, 'Invalid deployment slot')
  check(raw[12] === 0 || raw[12] === 1, 'Invalid upgrade authority flag')
  const upgradeAuthority = raw[12] ? getAddressDecoder().decode(raw.subarray(13, 45)) : null

  // The loader reserves all 45 bytes even when the authority is None.
  const end = 45 + binary.length
  check(binary.length > 0 && raw.length >= end, 'ProgramData too short')
  const executable = raw.subarray(45, end)
  const padding = raw.subarray(end)
  check(executable.equals(binary), 'Executable byte mismatch')
  check(padding.every(byte => byte === 0), 'Nonzero allocation padding')
  return {
    programData, slot, upgradeAuthority, sha256: sha256(executable), bytes: executable.length,
    programDataBytes: raw.length, paddingBytes: padding.length, paddingZero: true,
    programLamports: program.lamports, programDataLamports: data.lamports
  }
}
