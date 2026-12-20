import { z } from 'zod'
import { elapsed, Failure } from './proof.ts'

export function reason(e: unknown) {
  if (e instanceof Failure) return e.message
  if (e instanceof z.ZodError) return 'Unexpected service response'
  if (e instanceof Error && /^(AbortError|TimeoutError|McpError|StreamableHTTPError)$/.test(e.name)) return e.name
  return 'Request or validation failed'
}

export function publicFields(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const { lease_secret, source, files, so_base64, ...fields } = value as Record<string, unknown>
  return {
    ...fields,
    ...(source || files ? { sourceFile: 'amm.rt' } : {}),
    ...(so_base64 ? { binaryFile: 'amm.so' } : {})
  }
}

type Entry = {
  name: string, utc: string, offsetMs: number, durationMs?: number,
  request?: unknown, response?: unknown, error?: string
}

export class Trace {
  readonly startedUtc = new Date().toISOString()
  readonly start = performance.now()
  readonly stages: Entry[] = []
  readonly mcp: Entry[] = []
  readonly rpc: Entry[] = []

  async measure<T>(log: Entry[], name: string, fn: () => Promise<T>, request?: unknown): Promise<T> {
    const start = performance.now()
    const entry: Entry = { name, utc: new Date().toISOString(), offsetMs: elapsed(this.start, start) }
    log.push(entry)
    try {
      if (request) entry.request = publicFields(request)
      const result = await fn()
      if (log !== this.stages) entry.response = publicFields(result)
      return result
    } catch (err) {
      entry.error = reason(err)
      throw err
    } finally {
      entry.durationMs = elapsed(start, performance.now())
    }
  }

  stage<T>(name: string, fn: () => Promise<T>) {
    return this.measure(this.stages, name, fn)
  }
}
