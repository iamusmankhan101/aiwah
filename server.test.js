import test from 'node:test'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { story } from './story.js'

test('the whole shop, saving to files', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'aiwah-'))
  return story(t, { dir, port: 4300 + Math.floor(Math.random() * 400), run: ['server.js'], env: { DATABASE_URL: '' }, saved: () => readFileSync(join(dir, 'orders.jsonl'), 'utf8') })
})
