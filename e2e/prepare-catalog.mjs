import { stdout } from 'node:process'
import { database, fixture } from '../tests/database.js'

const db = await database()
try {
  await db.exec("update branches set rating_checked_at='2026-12-24' where rating_source is not null and rating_count>0")
  const data = await fixture(db)
  const centers = (await db.query('select * from centers')).rows
  stdout.write(JSON.stringify({ data, centers }))
} finally {
  await db.close()
}
