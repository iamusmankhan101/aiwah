// The Vercel version: api/index.js with a real (embedded) Postgres, including several copies running at once.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { sideBySide, story } from './story.js'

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

test('copies running side by side agree, with Postgres', async (t) => sideBySide(t, { port, run, env: (await postgres(t, port + 2000)).env }))

test('without a database it refuses, rather than losing orders', async (t) => {
  const child = spawn(process.execPath, run, { env: { ...process.env, VERCEL: '1', DATABASE_URL: '', PORT: port + 9 }, stdio: ['ignore', 'pipe', 'ignore'] })
  t.after(() => child.kill())
  await new Promise((r) => child.stdout.once('data', r))
  assert.equal((await fetch(`http://localhost:${port + 9}/api/products`)).status, 500)
})
