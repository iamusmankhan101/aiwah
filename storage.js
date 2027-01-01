// Where the shop's data lives: a Postgres database when DATABASE_URL is set (Vercel), otherwise files in the data folder.
// Both keep one append-only list of events, which server.js replays into memory.
//   pull()             events added since the last pull, oldest first
//   append(e)          saves an event; false when the same order or account email is already there
//   erase(id)          removes an account's events for good and tells every running copy to forget it
//   hit(key)           counts attempts in a 10-minute window, for rate limits
//   secret             signs logins; savePhoto, hasPhoto and photo hold uploads
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const uniq = (e) => (e.type === 'order' ? `order:${e.key}` : e.type === 'user' ? `user:${e.user.email}` : null)
const aboutUser = (e, id) => (e.type === 'user' ? e.user.id === id : ['password', 'block'].includes(e.type) && e.id === id)

export const openStorage = (dir) => {
  if (process.env.DATABASE_URL) return database(process.env.DATABASE_URL)
  // Online, files can vanish with the next update, so they are used only when a folder was chosen on purpose.
  if (process.env.VERCEL || (process.env.NODE_ENV === 'production' && !process.env.DATA_DIR)) throw new Error('DATABASE_URL is missing. Add the address of a Postgres database to the site settings, then redeploy.')
  return files(dir)
}

function files(dir) {
  const log = join(dir, 'orders.jsonl'), secretFile = join(dir, 'secret'), hits = new Map()
  mkdirSync(join(dir, 'uploads'), { recursive: true })
  const text = existsSync(log) ? readFileSync(log, 'utf8') : ''
  if (text && !text.endsWith('\n')) appendFileSync(log, '\n') // a crash mid-write must not swallow the next order
  let fresh = text.split('\n').filter(Boolean).flatMap((line, i) => {
    try { return [JSON.parse(line)] } catch { console.error(`orders.jsonl line ${i + 1} is damaged, skipped`); return [] }
  })
  const taken = new Set(fresh.map(uniq))
  try { writeFileSync(secretFile, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' }) } catch (e) { if (e.code !== 'EEXIST') throw e }
  const append = (e) => {
    const key = uniq(e)
    if (key && taken.has(key)) return false
    appendFileSync(log, JSON.stringify(e) + '\n', { mode: 0o600, flush: true })
    taken.add(key)
    fresh.push(e)
    return true
  }
  return {
    secret: readFileSync(secretFile, 'utf8'),
    pull: () => { const out = fresh; fresh = []; return out },
    append,
    erase(id) {
      const keep = readFileSync(log, 'utf8').split('\n').filter((line) => {
        try { const e = JSON.parse(line); if (!aboutUser(e, id)) return true; taken.delete(uniq(e)); return false } catch { return line }
      })
      writeFileSync(log + '.tmp', keep.join('\n') + '\n', { mode: 0o600, flush: true })
      renameSync(log + '.tmp', log)
      append({ type: 'user-delete', id })
    },
    hit(key) {
      const now = Date.now()
      if (hits.size > 10000) hits.clear()
      const recent = [...(hits.get(key) ?? []).filter((t) => now - t < 600000), now]
      hits.set(key, recent)
      return recent.length
    },
    savePhoto: (name, bytes) => writeFileSync(join(dir, name), bytes),
    hasPhoto: (name) => existsSync(join(dir, name)),
    photo: (name) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name)) : null),
  }
}

// ponytail: every copy of the site replays all events when it starts. Add snapshots past 100k or so.
async function database(connectionString) {
  const [{ default: pg }, { attachDatabasePool }] = await Promise.all([import('pg'), import('@vercel/functions')])
  const pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 })
  pool.on('error', (e) => console.error('Idle database connection closed:', e.message))
  attachDatabasePool(pool)
  const sql = async (text, ...values) => (await pool.query(text, values)).rows
  // One implicit transaction. The lock stops two starting copies from creating the tables at the same moment.
  await pool.query(`select pg_advisory_xact_lock(7201);
    create table if not exists events (id bigserial primary key, uniq text unique, data jsonb not null);
    create table if not exists photos (name text primary key, bytes bytea not null);
    create table if not exists hits (key text primary key, n int not null, since timestamptz not null);
    delete from hits where since < now() - interval '1 day'`)
  // Writers queue on the lock, so events become visible in id order and pull() can never skip one.
  const append = async (e, key = uniq(e)) => (await sql(
    `with l as (select pg_advisory_xact_lock(7202)) insert into events (uniq, data) select $1::text, $2::jsonb from l on conflict (uniq) do nothing returning id`, key, JSON.stringify(e))).length > 0
  await append({ type: 'secret', value: randomBytes(32).toString('hex') }, 'secret') // kept from the first start on
  let last = 0
  return {
    secret: (await sql(`select data from events where uniq = 'secret'`))[0].data.value,
    async pull() {
      const rows = (await sql('select id, data from events where id > $1 order by id', last)).filter((r) => Number(r.id) > last) // another request may have pulled meanwhile
      if (rows.length) last = Number(rows.at(-1).id)
      return rows.map((r) => r.data)
    },
    append,
    erase: (id) => sql(
      `with l as (select pg_advisory_xact_lock(7202)),
       gone as (delete from events where (data->>'type' = 'user' and data->'user'->>'id' = $1) or (data->>'type' in ('password', 'block') and data->>'id' = $1))
       insert into events (data) select jsonb_build_object('type', 'user-delete', 'id', $1::text) from l`, id),
    hit: async (key) => (await sql(
      `insert into hits values ($1, 1, now()) on conflict (key) do update set
       n = case when hits.since < now() - interval '10 minutes' then 1 else hits.n + 1 end,
       since = case when hits.since < now() - interval '10 minutes' then now() else hits.since end returning n`, key))[0].n,
    savePhoto: (name, bytes) => sql('insert into photos values ($1, $2) on conflict do nothing', name, bytes),
    hasPhoto: async (name) => (await sql('select 1 from photos where name = $1', name)).length > 0,
    photo: async (name) => (await sql('select bytes from photos where name = $1', name))[0]?.bytes ?? null,
  }
}
