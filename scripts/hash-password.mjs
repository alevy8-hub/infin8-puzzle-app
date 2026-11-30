// Usage: npm run hash-password -- "the subscriber password"
// Prints only the SHA-256 hex to paste into src/config/subscriber.ts.
import { createHash } from 'node:crypto'
const pw = (process.argv[2] ?? '').trim()
if (!pw) {
  console.error('Usage: npm run hash-password -- "the subscriber password"')
  process.exit(1)
}
console.log(createHash('sha256').update(pw).digest('hex'))
