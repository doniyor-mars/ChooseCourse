import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { argv, env, execPath, exitCode } from 'node:process'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import Papa from 'papaparse'

export function compareJournal(local, csv) {
  const parsed = Papa.parse(csv, { header: true, skipEmptyLines: 'greedy', delimiter: ',' })
  if (parsed.errors.length || !parsed.data.length) throw Error('Empty or invalid migration journal')
  for (const [index, row] of parsed.data.entries()) {
    const expected = local[index]
    if (!expected) throw Error('Remote database has versions beyond the local chain')
    if (row.version !== expected.version || row.checksum !== expected.checksum)
      throw Error(
        'Migration history differs at local version ' +
          expected.version +
          '. Stop and reconcile before applying SQL.',
      )
  }
  return local.slice(parsed.data.length).map((row) => row.version)
}

function check() {
  // Recompute checksums with the existing verifier. Never stamp or apply SQL.
  const output = execFileSync(execPath, ['scripts/migrations.mjs'], { encoding: 'utf8' })
  const local = output
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const [version, checksum] = line.split(' ')
      return { version, checksum }
    })
  let csv
  if (argv.length === 3) {
    csv = readFileSync(argv[2], 'utf8')
  } else {
    if (argv.length !== 2 || !(env.PGHOST || env.PGSERVICE))
      throw Error('Provide a journal CSV path or configure PGHOST / PGSERVICE')
    try {
      csv = execFileSync(
        'psql',
        [
          '-X',
          '-w',
          '-q',
          '-v',
          'ON_ERROR_STOP=1',
          '-c',
          'BEGIN READ ONLY; COPY (SELECT version, checksum FROM cc.migrations ORDER BY version) TO STDOUT WITH CSV HEADER; ROLLBACK;',
        ],
        { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 20000 },
      )
    } catch {
      throw Error('Could not read cc.migrations. Check psql, connection settings and SELECT permission.')
    }
  }
  const pending = compareJournal(local, csv)
  if (pending.length) throw Error('Pending migrations in order: ' + pending.join(', '))
  console.log('Migration journal matches through ' + local.at(-1).version)
}
if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  try {
    check()
  } catch (error) {
    console.error(error.code ? 'Failed to read journal or verify local migrations' : error.message)
    process.exitCode = exitCode || 1
  }
}
