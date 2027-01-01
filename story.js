import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { rmSync } from 'node:fs'

/** The whole shop, start to finish. `run` is how to start the server, `saved` reads everything it has stored. */
export async function story(t, { dir, port, run, env, saved }) {
  const url = `http://localhost:${port}`
  const password = crypto.randomUUID()
  // Minimal local mail server: nothing leaves this computer.
  const mails = []
  const smtp = createServer((c) => {
    let data = null
    c.on('error', () => {}).write('220 test\r\n')
    c.on('data', (b) => {
      const t = b.toString()
      if (data !== null || /^DATA/i.test(t)) {
        if (data === null) { data = ''; return c.write('354 go\r\n') }
        data += t
        if (data.endsWith('\r\n.\r\n')) { mails.push(data); data = null; c.write('250 ok\r\n') }
      } else if (/^EHLO/i.test(t)) c.write('250-test\r\n250 AUTH PLAIN\r\n')
      else if (/^AUTH/i.test(t)) c.write('235 ok\r\n')
      else if (/^QUIT/i.test(t)) c.end('221 bye\r\n')
      else c.write('250 ok\r\n')
    })
  })
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r))
  let child
  const start = () => new Promise((ok, bad) => {
    child = spawn(process.execPath, run, { env: { ...process.env, ...env, DATA_DIR: dir, PORT: port, ADMIN_PASSWORD: password, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_PASSWORD: 'x', SITE_URL: 'https://shop.test' } })
    child.stdout.once('data', ok); child.once('exit', () => bad(new Error('server did not start')))
  })
  t.after(() => { child.kill(); smtp.close(); rmSync(dir, { recursive: true, force: true }) })
  await start()
  const post = (extra) => fetch(url + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: '<b>Eve</b>', phone: '0300 1234567', house: 'House 5', street: 'Street 2', email: 'buyer@example.com', phone2: '0321 7654321', area: 'DHA Phase 5', items: { 'couscous-500g': 2 }, total: 1600, delivery: 200, key: 'k'.repeat(20), ...extra }) })

  const first = await post()
  assert.equal(first.status, 201)
  const { id } = await first.json()
  assert.equal((await (await post()).json()).id, id, 'retry returns the same order')
  assert.equal((await post({ total: 1, key: 'z'.repeat(20) })).status, 409)

  for (let i = 0; i < 40 && mails.length < 2; i++) await new Promise((r) => setTimeout(r, 50))
  assert.equal(mails.length, 2, 'one email to the shop and one to the customer')
  const [shop, buyer] = ['info@aiwahfoods.com', 'buyer@example.com'].map((to) => mails.find((m) => m.includes(`\nTo: ${to}`)).replace(/=\r\n/g, ''))
  assert.ok(buyer.includes('PKR 1,800') && !buyer.includes('Eve') && !buyer.includes('House 5'))
  assert.ok(shop.includes(`New order ${id}`) && shop.includes('House 5, Street 2, DHA Phase 5, Lahore') && shop.includes('To collect: PKR 1,800'))

  assert.equal((await fetch(url + '/data/orders.jsonl')).status, 404)
  assert.equal((await fetch(url + '/..%2fserver.js')).status, 404)

  const call = (path, body, cookie = '', extra) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie, ...extra }, body: JSON.stringify(body) })
  const session = (res) => res.headers.get('set-cookie').split(';')[0]

  // admin: closed to everyone else
  const actions = ['order', 'product', 'product-delete', 'user', 'image']
  for (const cookie of ['', 'admin=owner.9999999999999.x'])
    for (const res of [await fetch(url + '/api/admin', { headers: { Cookie: cookie } }), ...await Promise.all(actions.map((a) => call(`/api/admin/${a}`, {}, cookie)))]) assert.equal(res.status, 401)
  assert.equal((await call('/api/admin/login', { password: 'undefined' })).status, 401)
  const entered = await call('/api/admin/login', { password })
  assert.equal(entered.status, 200)
  assert.match(entered.headers.get('set-cookie'), /Path=\/api\/admin; HttpOnly; SameSite=Strict; .*Secure/)
  const boss = session(entered)
  const manage = (action, body, extra) => call(`/api/admin/${action}`, body, boss, extra)
  const panel = async () => (await fetch(url + '/api/admin', { headers: { Cookie: boss } })).json()
  const shelf = async () => (await (await fetch(url + '/api/products')).json()).products

  // admin: orders
  for (const site of ['cross-site', 'same-site']) assert.equal((await manage('order', { id, status: 'confirmed' }, { 'Sec-Fetch-Site': site })).status, 415)
  assert.equal((await manage('order', { id, status: 'confirmed' })).status, 200)
  assert.equal((await manage('order', { id, status: 'eaten' })).status, 400)
  assert.equal((await manage('order', { id, delivery: 1 })).status, 400, 'listed areas keep their fixed charge')
  const far = await (await post({ area: 'Outside Lahore', city: 'Karachi', delivery: null, key: 'f'.repeat(20) })).json()
  assert.equal((await manage('order', { id: far.id, delivery: -5 })).status, 400)
  assert.equal((await manage('order', { id: far.id, delivery: 450 })).status, 200)

  // admin: products
  const photo = (bytes) => fetch(url + '/api/admin/image', { method: 'POST', headers: { 'Content-Type': 'image/jpeg', Cookie: boss }, body: bytes })
  assert.equal((await photo(Buffer.from('<svg onload=alert(1)>'))).status, 400, 'only real photos')
  const { image } = await (await photo(Buffer.from('ffd8ffe000104a46', 'hex'))).json()
  assert.equal((await fetch(url + image)).headers.get('content-type'), 'image/jpeg')
  const item = { name: 'Date Couscous', size: '250 g', note: '', desc: 'Sweet.', cat: 'packs', price: 950, tone: '#aa7733', state: 'live', images: [image, 'handover'] }
  for (const wrong of [{ name: ' ' }, { price: 9.5 }, { price: -1 }, { price: '950' }, { cat: 'constructor' }, { tone: 'red;' }, { state: 'x' }, { images: [] }, { images: ['../../secret'] }, { images: ['/uploads/../secret'] }, { images: ['javascript:1'] }, { id: 'nope' }])
    assert.equal((await manage('product', { ...item, ...wrong })).status, 400, JSON.stringify(wrong))
  const made = await (await manage('product', item)).json()
  assert.equal(made.id, 'date-couscous')
  assert.equal((await (await manage('product', { ...item, name: 'New' })).json()).id, 'new-2', '/admin/products/new stays free')
  const buy = (price, key) => post({ items: { 'date-couscous': 1 }, total: price, key: key.repeat(20) })
  assert.equal((await buy(950, 'p')).status, 201)
  await manage('product', { ...item, id: made.id, price: 1000 })
  assert.equal((await buy(950, 'q')).status, 409, 'the new price applies at once')
  for (const state of ['soldout', 'hidden']) {
    await manage('product', { ...item, id: made.id, state })
    assert.equal((await buy(950, 'r')).status, 400, `${state} cannot be bought`)
  }
  assert.ok(!(await shelf()).some((p) => p.id === made.id), 'hidden products stay private')
  assert.equal((await manage('product-delete', { id: 'new-2' })).status, 200)

  const mine = async (cookie) => (await (await fetch(url + '/api/me', { headers: { Cookie: cookie } })).json()).account
  const pw = crypto.randomUUID(), pw2 = crypto.randomUUID()
  const joined = await call('/api/signup', { name: 'Buyer', email: ' Buyer@Example.com ', password: pw })
  assert.equal(joined.status, 201)
  assert.match(joined.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; .*Secure/)
  const buyerCookie = session(joined)
  assert.deepEqual((await mine(buyerCookie)).orders, [], 'an earlier guest order with the same email is not exposed')
  assert.equal((await call('/api/signup', { name: 'X', email: 'buyer@example.com', password: pw })).status, 409)
  assert.equal((await call('/api/signup', { name: 'X', email: 'x@example.com', password: 'short' })).status, 400)
  assert.equal((await call('/api/login', { email: 'buyer@example.com', password: pw2 })).status, 401)
  assert.equal((await call('/api/login', { email: 'nobody@example.com', password: pw })).status, 401)
  assert.equal((await call('/api/login', { email: 'buyer@example.com', password: pw }, '', { 'Sec-Fetch-Site': 'cross-site' })).status, 415)
  const own = await (await call('/api/orders', { name: 'Buyer', phone: '03001234567', house: '1', street: '2', area: 'Gulberg', items: { 'couscous-500g': 1 }, total: 800, delivery: 300, key: 'a'.repeat(20), userId: 'x' }, buyerCookie)).json()
  const other = session(await call('/api/signup', { name: 'Other', email: 'other@example.com', password: pw }))
  const seen = await mine(buyerCookie)
  assert.deepEqual(seen.orders.map((o) => o.id), [own.id])
  assert.ok(!JSON.stringify(seen).includes('password'))
  assert.deepEqual((await mine(other)).orders, [], 'customers cannot see each other')
  const [uid, exp, sig] = buyerCookie.replace('session=', '').split('.')
  for (const forged of [`${uid}.${exp}.x`, `${uid}.${Number(exp) + 1}.${sig}`, `${uid}.1.${sig}`]) assert.equal(await mine('session=' + forged), null)

  // password reset
  assert.equal((await call('/api/forgot', { email: 'nobody@example.com' })).status, 200)
  assert.equal((await call('/api/forgot', { email: 'buyer@example.com' })).status, 200)
  let letter
  for (let i = 0; i < 40 && !letter; i++) { await new Promise((r) => setTimeout(r, 50)); letter = mails.find((m) => m.includes('Reset your Aiwah password')) }
  const token = /\/reset#(\S+)/.exec(letter.replace(/=\r\n/g, ''))[1]
  assert.equal(await mine('session=' + token), null, 'a reset link is not a login')
  const changed = await call('/api/reset', { token, password: pw2 })
  assert.equal(changed.status, 200)
  assert.equal((await call('/api/reset', { token, password: pw })).status, 400, 'a link works once')
  assert.equal(await mine(buyerCookie), null, 'old sessions end')

  child.removeAllListeners('exit'); child.kill(); await new Promise((r) => child.once('exit', r))
  await start()
  const kept = await panel()
  assert.equal(kept.orders.find((o) => o.id === id).status, 'confirmed')
  assert.equal(kept.orders.find((o) => o.id === far.id).delivery, 450)
  assert.deepEqual([kept.products.find((p) => p.id === made.id).state, kept.products.length], ['hidden', 4], 'products survive a restart')
  assert.ok(!JSON.stringify(kept).includes((await saved()).match(/"password":"([^"]+)/)[1]), 'password hashes stay on the server')
  assert.equal((await call('/api/login', { email: 'buyer@example.com', password: pw2 })).status, 200)
  assert.equal((await mine(session(changed))).orders[0].id, own.id, 'sessions survive a restart')

  // admin: users
  const target = kept.users.find((u) => u.email === 'other@example.com').id
  const { token: link } = await (await manage('user', { id: target, action: 'link' })).json()
  const moved = session(await call('/api/reset', { token: link, password: pw2 }))
  assert.equal((await mine(moved)).email, 'other@example.com', 'the owner can hand out a reset link')
  await manage('user', { id: target, action: 'block' })
  assert.equal(await mine(moved), null, 'blocking ends the session')
  assert.equal((await call('/api/login', { email: 'other@example.com', password: pw2 })).status, 403)
  await manage('user', { id: target, action: 'unblock' })
  assert.equal((await mine(moved)).email, 'other@example.com')
  assert.equal((await manage('user', { id: target, action: 'delete' })).status, 200)
  const disk = (await saved())
  assert.ok(!disk.includes('other@example.com') && disk.includes(id), 'a deleted account leaves the disk, orders stay')
  assert.equal(disk.split(target).length, 2, 'only the marker with its random id is left')
  assert.equal((await call('/api/login', { email: 'buyer@example.com', password: pw2 })).status, 200)

  let last
  for (let i = 0; i < 11; i++) last = await call('/api/login', { email: 'guess@example.com', password: pw })
  assert.equal(last.status, 429, 'password guessing is limited')
}

/** Three copies of the site on one database, all starting and writing at the same moment. */
export async function sideBySide(t, { port, run, env }) {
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
}
