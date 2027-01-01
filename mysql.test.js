// The Hostinger version, on a real MySQL server. Needs MYSQL_TEST_URL, for example mysql://root@127.0.0.1:3306,
// where it makes and removes its own databases. Skipped without it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import mysql from 'mysql2/promise'
import { sideBySide, story } from './story.js'

const server = process.env.MYSQL_TEST_URL, skip = !server && 'MYSQL_TEST_URL is not set', run = ['start.js']
const port = 5300 + Math.floor(Math.random() * 400)
async function database(t, name) {
  const db = await mysql.createConnection(server)
  await db.query(`create database ${name}`)
  await db.query(`use ${name}`)
  t.after(async () => { await db.query(`drop database ${name}`); await db.end() })
  return { db, env: { NODE_ENV: 'production', DATABASE_URL: `${server.replace(/\/$/, '')}/${name}` } }
}

test('the whole shop, on Hostinger with MySQL', { skip }, async (t) => {
  const { db, env } = await database(t, `aiwah_test_a${port}`)
  const dir = join(tmpdir(), `aiwah-unused-${port}`)
  await story(t, { dir, port, run, env, saved: async () => (await db.query('select data from events order by id'))[0].map((r) => r.data).join('\n') })
  assert.ok(!existsSync(dir), 'nothing is written to disk')
})

test('copies running side by side agree, with MySQL', { skip }, async (t) => sideBySide(t, { port: port + 10, run, env: (await database(t, `aiwah_test_b${port}`)).env }))
