import { database, sql } from './database.js'
export const ids = Array.from({ length: 5 }, (_, i) => '10000000-0000-4000-8000-00000000000' + i)
export async function platform(t, steps = []) {
  const db = await database()
  t.after(() => db.close())
  return initializePlatform(db, steps)
}
export async function initializePlatform(db, steps) {
  await db.exec(`create role anon; create role authenticated;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 grant all on all tables in schema public to authenticated,anon;
 grant all on all sequences in schema public to authenticated,anon;
 alter default privileges in schema public grant all on tables to authenticated,anon;
 alter default privileges in schema public grant execute on functions to authenticated,anon;
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;`)
  await db.exec(await sql('migrations/001_catalog_indexes'))
  await db.exec(await sql('migrations/012_auth'))
  for (const id of ids) await db.query('insert into auth.users values ($1)', [id])
  for (const [i, role] of ['admin', 'owner', 'moderator'].entries())
    await db.query('update profiles set role=$1 where id=$2', [role, ids[i]])
  for (const step of steps) await db.exec(await sql('migrations/' + step))
  const login = (i) => db.exec("reset role; set role authenticated; set test.uid='" + ids[i] + "'")
  return { db, login }
}
