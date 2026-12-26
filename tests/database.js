import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
export const sql = (file) => readFile(file + '.sql', 'utf8')
export async function database() {
  const db = new PGlite()
  await db.exec(await sql('schema'))
  await db.exec(await sql('seed_test'))
  return db
}

export async function fixture(db) {
  const rows = async (query) => (await db.query(query)).rows
  return {
    courses: await rows(`select c.*, json_build_object('name',z.name,'branches',
      (select json_agg(b) from branches b where b.center_id=z.id)) centers
      from courses c join centers z on z.id=c.center_id order by c.id`),
    categories: await rows('select * from categories'),
    districts: await rows('select * from districts'),
  }
}
