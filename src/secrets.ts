import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

export function suspicious(text: string) {
  return [
    /drfs_[\w-]{8,}|(?:gh[pousr]_|github_pat_|sk-|npm_)[\w-]{16,}/,
    /["']?cookie["']?\s*[:=]\s*["'][^"']+=/i,
    /-----BEGIN [\w ]*PRIVATE KEY-----|\bBearer\s+[\w.-]{8,}/i,
    /["']?(authorization|lease_secret|mcp-session-id|session[_-]?(?:token|id)|api[_-]?key|private[_-]?key|access[_-]?token|password)["']?\s*[:=]\s*["'][^"']+/i,
    /(?:\/(?:Users|home)\/[\w.-]+\/|[A-Z]:\\+Users\\+[\w.-]+\\+)/i,
    /\[(?:\s*\d{1,3}\s*,){63}\s*\d{1,3}\s*\]/,
    /\w+:\/\/[^/\s]+:[^/\s]+@/
  ].some(pattern => pattern.test(text))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const staged = process.argv.includes('--staged')
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  const paths = git('ls-files', '-z', ...(staged ? [] : ['--others','--exclude-standard','--cached']))
  for (const path of paths.split('\0').filter(Boolean)) {
    const content = staged ? git('show', ':' + path) : readFileSync(path, 'utf8')
    if (/(^|\/)(\.env|.*keypair|id_rsa|.*\.pem)/i.test(path) || suspicious(content)) {
      console.error('Possible sensitive data in', path)
      process.exitCode = 1
    }
  }
}
