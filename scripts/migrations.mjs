import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { argv } from 'node:process'

// Hash LF-normalized SQL with only its own checksum zeroed. Include the previous checksum.
const files = readdirSync('migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()
let previous
for (const file of files) {
  const path = 'migrations/' + file
  const id = file.slice(0, 3)
  const original = readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  const stamp =
    /insert into cc\.migrations\(version,checksum\) values \('(\d{3})','([a-f0-9]{64})'\);\ncommit;\s*$/
  if (original.match(stamp)?.[1] !== id) throw Error('Invalid stamp: ' + file)
  let sql = original.replace(stamp, (_, v, hash) => _.replace(hash, '0'.repeat(64)))
  if (previous) {
    const link = /from cc\.migrations where version='(\d{3})'(?: and checksum='[a-f0-9]{64}')?\)/
    if (sql.match(link)?.[1] !== previous.id) throw Error('Wrong predecessor: ' + file)
    sql = sql.replace(
      link,
      "from cc.migrations where version='" + previous.id + "' and checksum='" + previous.hash + "')",
    )
  }
  const hash = createHash('sha256').update(sql).digest('hex')
  sql = sql.replace(stamp, (_, v, zero) => _.replace(zero, hash))
  if (sql !== original) {
    if (!argv.includes('--stamp')) throw Error('Checksum mismatch: ' + file)
    writeFileSync(path, sql)
  }
  previous = { id, hash }
  console.log(id, hash)
}
