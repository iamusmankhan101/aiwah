// The Vercel version: api/index.js with a real (embedded) Postgres, including several copies running at once.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { story } from './story.js'

const run = ['--input-type=module', '-e', "import { createServer } from 'node:http'; import h from './api/index.js'; createServer(h).listen(process.env.PORT, () => console.log('up'))"]
const port = 4800 + Math.floor(Math.random() * 400)
async function postgres(t, port) {
  const db = await PGlite.create()
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 })
  await server.start()
  t.after(async () => { await server.stop(); await db.close() })
  return { db, env: { VERCEL: '1', DATABASE_URL: `postgres://postgres:x@127.0.0.1:${port}/postgres?sslmode=disable` } }
}

test('the whole shop, on Vercel with Postgres', async (t) => {
  const { db, env } = await postgres(t, port + 1000)
  const dir = join(tmpdir(), `aiwah-unused-${port}`)
  await story(t, { dir, port, run, env, saved: async () => JSON.stringify((await db.query('select data from events order by id')).rows) })
  assert.ok(!existsSync(dir), 'nothing is written to disk')
})

test('copies running side by side agree', async (t) => {
  const { env } = await postgres(t, port + 2000)
  const urls = await Promise.all([1, 2, 3].map((n) => new Promise((ok, bad) => {
    const child = spawn(process.execPath, run, { env: { ...process.env, ...env, PORT: port + n, SMTP_PASSWORD: '', ADMIN_PASSWORD: 'only-for-this-test' }, stdio: ['ignore', 'pipe', 'inherit'] })
    t.after(() => child.kill())
    child.stdout.once('data', () => ok(`http://localhost:${port + n}`)); child.once('exit', () => bad(new Error('did not start')))
  })))
  const post = (url, path, body, cookie = '') => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) })
  const order = (key) => ({ name: 'N', phone: '03001234567', house: '1', street: '2', area: 'Gulberg', items: { 'couscous-500g': 1 }, total: 800, delivery: 300, key: key.repeat(20) })
  // All three start cold at once: one set of tables, one signing key.
  const same = await Promise.all(urls.flatMap((u) => [1, 2].map(async () => (await (await post(u, '/api/orders', order('s'))).json()).id)))
  assert.ok(same[0] && new Set(same).size === 1, 'six taps on three copies make one order')
  const different = await Promise.all([...'abcdefghi'].map(async (k, i) => (await (await post(urls[i % 3], '/api/orders', order(k))).json()).id))
  const boss = (await post(urls[0], '/api/admin/login', { password: 'only-for-this-test' })).headers.get('set-cookie').split(';')[0]
  for (const u of urls) {
    const { orders } = await (await fetch(u + '/api/admin', { headers: { Cookie: boss } })).json()
    assert.deepEqual(orders.map((o) => o.id).sort(), [same[0], ...different].sort(), 'every copy has every order, and accepts the same login')
  }
  const password = crypto.randomUUID()
  const joined = await Promise.all(urls.map((u) => post(u, '/api/signup', { name: 'N', email: 'n@example.com', password })))
  assert.deepEqual(joined.map((r) => r.status).sort(), [201, 409, 409], 'one account per email')
  const cookie = joined.find((r) => r.status === 201).headers.get('set-cookie').split(';')[0]
  const who = async (u) => (await (await fetch(u + '/api/me', { headers: { Cookie: cookie } })).json()).account
  assert.equal((await who(urls[1])).name, 'N')
  const { users } = await (await fetch(urls[2] + '/api/admin', { headers: { Cookie: boss } })).json()
  await post(urls[2], '/api/admin/user', { id: users[0].id, action: 'delete' }, boss)
  for (const u of urls) assert.equal(await who(u), null, 'a deleted account is gone everywhere')
  const tries = []
  for (let i = 0; i < 12; i++) tries.push((await post(urls[i % 3], '/api/login', { email: 'g@example.com', password })).status)
  assert.equal(tries.at(-1), 429, 'guessing is counted across copies')
})

test('without a database it refuses, rather than losing orders', async (t) => {
  const child = spawn(process.execPath, run, { env: { ...process.env, VERCEL: '1', DATABASE_URL: '', PORT: port + 9 }, stdio: ['ignore', 'pipe', 'ignore'] })
  t.after(() => child.kill())
  await new Promise((r) => child.stdout.once('data', r))
  assert.equal((await fetch(`http://localhost:${port + 9}/api/products`)).status, 500)
})
