// Run separately from tests. The credential stays in this process.
import { readFileSync, readdirSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.',import.meta.url))
const key = parseEnv(readFileSync(join(root,'.env.local'),'utf8')).ORS_API_KEY?.trim()
if (!key) throw Error('Cannot verify build without a configured credential.')
const dist = join(root,'dist')
for (const entry of readdirSync(dist,{recursive:true,withFileTypes:true})) {
  if (!entry.isFile()) continue
  const bytes = readFileSync(join(entry.parentPath,entry.name))
  if (bytes.includes(key) || bytes.includes('ORS_API_KEY')) throw Error('Credential isolation check failed.')
}
console.log('Build output passed credential isolation check.')
