// Run separately from tests. The credential stays in this process.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.',import.meta.url))
const path = join(root,'.env.local')
const key = existsSync(path) && parseEnv(readFileSync(path,'utf8')).ORS_API_KEY?.trim()
const dist = join(root,'dist')
for (const entry of readdirSync(dist,{recursive:true,withFileTypes:true})) {
  if (!entry.isFile()) continue
  const bytes = readFileSync(join(entry.parentPath,entry.name))
  if ((key && bytes.includes(key)) || bytes.includes('ORS_API_KEY')) throw Error('Credential isolation check failed.')
}
console.log(key ? 'Build output passed credential isolation check.' : 'No routing key configured. Checked build for the variable name only.')
