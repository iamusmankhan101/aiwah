// Serves the built site, receives orders, emails them to the shop and runs the owner panel at /admin.
import { createHash, createHmac, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { waitUntil } from '@vercel/functions'
import nodemailer from 'nodemailer'
import { catalog, categories } from './src/catalog.js'
import { deliveryFee } from './src/delivery.js'
import { EMAIL, PHONE, checkOrder, due, isEmail, feeText, orderMessage, pkr } from './src/order.js'
import { openStorage } from './storage.js'

const root = fileURLToPath(new URL('.', import.meta.url))
try { process.loadEnvFile(join(root, '.env')) } catch {} // optional file
const dataDir = resolve(root, process.env.DATA_DIR || 'data')
const statuses = ['new', 'confirmed', 'delivered', 'cancelled']

// Everything in memory, rebuilt from the stored events: one per order, product, account or change to one.
const orders = new Map(), byKey = new Map(), users = new Map(), byEmail = new Map()
const products = new Map(catalog.map((p) => [p.id, { state: 'live', ...p }]))
function apply(e) {
  if (e.type === 'order') { orders.set(e.order.id, { ...e.order, status: 'new' }); byKey.set(e.key, e.order.id) }
  else if (e.type === 'user') { users.set(e.user.id, e.user); byEmail.set(e.user.email, e.user) }
  else if (e.type === 'fee' && orders.has(e.id)) orders.get(e.id).delivery = e.delivery
  else if (e.type === 'product') products.set(e.product.id, e.product)
  else if (e.type === 'product-delete') products.delete(e.id)
  else if (e.type === 'block') users.get(e.id).blocked = e.blocked
  else if (e.type === 'user-delete') { byEmail.delete(users.get(e.id)?.email); users.delete(e.id) }
  else if (e.type === 'password') users.get(e.id).password = e.password
  else if (e.type === 'status' && orders.has(e.id)) orders.get(e.id).status = e.status
}

let store, starting
async function sync() {
  for (const e of await store.pull()) try { apply(e) } catch { console.error(`Skipped a ${e.type} event that no longer fits`) }
}
/** Opens the storage on the first request, then picks up what other running copies have saved. */
async function ready() {
  starting ??= (async () => { store = await openStorage(dataDir) })()
  try { await starting } catch (e) { starting = null; throw e } // try again on the next request
  await sync()
}
/** Saves an event. False when that order or email was already saved. */
async function record(e) { const added = await store.append(e); await sync(); return added }

const { SMTP_HOST = 'mail.spacemail.com', SMTP_PORT = '465', SMTP_USER = EMAIL, SMTP_PASSWORD, ORDER_EMAIL = EMAIL } = process.env
const mail = SMTP_PASSWORD && nodemailer.createTransport({
  host: SMTP_HOST, port: Number(SMTP_PORT), secure: SMTP_PORT === '465', requireTLS: SMTP_HOST !== '127.0.0.1',
  auth: { user: SMTP_USER, pass: SMTP_PASSWORD }, connectionTimeout: 15000, socketTimeout: 30000,
})
// The order is already saved, so a mail problem is logged and retried but never shown to the customer.
// ponytail: retries live in memory and are lost on restart; /admin always has every order.
const RETRIES = process.env.VERCEL ? [5000] : [30000, 300000] // Vercel stops the function after a minute
const deliver = (label, message) => waitUntil(attempt(label, message, RETRIES)) // keeps Vercel running after the reply
async function attempt(label, message, waits) {
  try {
    await mail.sendMail({ from: `Aiwah <${SMTP_USER}>`, ...message })
    console.log(`Emailed ${label}`)
  } catch (e) {
    console.error(`Could not email ${label}: ${e.message}`)
    if (!waits.length) return
    await new Promise((r) => setTimeout(r, waits[0]))
    return attempt(label, message, waits.slice(1))
  }
}
function notify(order) {
  if (!mail) return
  deliver(`order ${order.id} to the shop`, { to: ORDER_EMAIL, replyTo: order.email, subject: `New order ${order.id}: ${due(order)}`, text: orderMessage(order) })
  // Anyone can type any address here, so this email carries nothing the customer typed: no name, address or notes.
  if (order.email) deliver(`order ${order.id} to the customer`, {
    to: order.email, replyTo: ORDER_EMAIL, subject: `Your Aiwah order ${order.id}`,
    text: `Thank you for your order.\n\nOrder ${order.id}\n${order.lines.map((l) => `${l.qty} x ${l.name} = ${pkr(l.price * l.qty)}`).join('\n')}\nDelivery: ${feeText(order.delivery)}\nCash to pay on delivery: ${due(order)}\n\nWe will contact you to confirm delivery. Questions? Reply to this email or call +${PHONE}.\n\nAiwah, a taste of Tripoli`,
  })
}

const { VERCEL_PROJECT_PRODUCTION_URL: VERCEL_URL } = process.env
const SITE_URL = (process.env.SITE_URL || (VERCEL_URL ? `https://${VERCEL_URL}` : '')).replace(/\/+$/, '')

async function tooMany(req, action, max = 20, who) {
  const ip = ((process.env.TRUST_PROXY || process.env.VERCEL) && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress
  return (await store.hit(hash(`${action} ${who ?? ip}`).toString('hex'))) > max
}

function send(res, status, body, headers = {}) {
  const json = typeof body !== 'string'
  res.writeHead(status, { 'Content-Type': json ? 'application/json' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers })
  res.end(json ? JSON.stringify(body) : body)
}
async function read(req, max = 10000) {
  let size = 0
  const chunks = []
  for await (const c of req) { if ((size += c.length) > max) throw new Error('too large'); chunks.push(c) }
  return Buffer.concat(chunks)
}

const onSale = () => [...products.values()].filter((p) => p.state !== 'hidden')

async function createOrder(req, res, body) {
  if (await tooMany(req, 'order')) return send(res, 429, { error: 'Too many attempts. Please wait a few minutes, or call us.' })
  const { order, error, status } = checkOrder(body, onSale())
  if (error) return send(res, status, { error })
  if (typeof body.key !== 'string' || body.key.length < 16 || body.key.length > 64) return send(res, 400, { error: 'Invalid order.' })
  let saved = orders.get(byKey.get(body.key))
  let isNew = false
  if (!saved) {
    let id
    do id = 'AW-' + Array.from({ length: 6 }, () => '23456789ABCDEFGHJKMNPQRSTVWYZ'[randomInt(29)]).join(''); while (orders.has(id))
    let added
    try { added = await record({ type: 'order', key: body.key, order: { id, date: new Date().toISOString(), ...order, userId: currentUser(req)?.id } }) } catch (e) {
      console.error('ORDER NOT SAVED', e)
      return send(res, 500, { error: 'We could not save your order. Please try again, or call us.' })
    }
    isNew = added // false when a double tap was saved a moment earlier
    saved = orders.get(byKey.get(body.key))
    if (added) console.log(`New order ${id}: ${due(saved)}`)
  }
  send(res, 201, { id: saved.id, date: saved.date, delivery: saved.delivery, payment: saved.payment, emailed: Boolean(mail && saved.email) })
  if (isNew) notify(saved) // after the reply: email trouble must never look like a failed order
}

// Accounts. Passwords are kept only as salted scrypt hashes.
const stretch = (password, salt) => new Promise((ok, bad) =>
  scrypt(password.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? bad(e) : ok(key.toString('hex')))))
async function hashPassword(password) { const salt = randomBytes(16).toString('hex'); return `${salt}:${await stretch(password, salt)}` }
async function passwordMatches(password, stored) {
  const [salt, key] = (stored ?? `${'0'.repeat(32)}:${'0'.repeat(64)}`).split(':') // unknown emails take just as long
  return timingSafeEqual(Buffer.from(await stretch(password, salt)), Buffer.from(key)) && Boolean(stored)
}
const badPassword = (p) => typeof p !== 'string' || p.length < 8 || p.length > 128

// Signed tokens for login and password reset. The signature covers the current password hash,
// so changing the password ends every session and uses up every reset link.
// ponytail: logout only clears the cookie; store sessions if you need "log out of all devices".
const sign = (use, user, expires) => createHmac('sha256', store.secret).update(`${use}|${user.id}|${expires}|${user.password}`).digest('base64url')
const makeToken = (use, user, ms) => { const expires = Date.now() + ms; return `${user.id}.${expires}.${sign(use, user, expires)}` }
function validToken(use, user, token) {
  const [, expires, signature] = String(token ?? '').split('.')
  return Boolean(signature) && Number(expires) > Date.now() && timingSafeEqual(hash(signature), hash(sign(use, user, expires)))
}
function userFrom(use, token) {
  const user = users.get(String(token ?? '').split('.')[0])
  return user && !user.blocked && validToken(use, user, token) ? user : null
}
const readCookie = (req, name) => (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith(name + '='))?.slice(name.length + 1)
const currentUser = (req) => userFrom('login', readCookie(req, 'session'))
const SECURE = SITE_URL.startsWith('https:') ? '; Secure' : ''
const MONTH = 30 * 86400000
const cookie = (value, age) => ({ 'Set-Cookie': `session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${SECURE}` })

function account(user) {
  const own = [...orders.values()].filter((o) => o.userId === user.id).reverse().map(({ userId, ...o }) => o)
  return { account: { name: user.name, email: user.email, orders: own } }
}
const signedIn = (res, user, status = 200) => send(res, status, account(user), cookie(makeToken('login', user, MONTH), MONTH / 1000))
const emailOf = (body) => (typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 121) : '')
const SLOW = { error: 'Too many attempts. Please wait 10 minutes and try again.' }

function me(req, res) {
  const user = currentUser(req)
  send(res, 200, user ? account(user) : { account: null })
}
async function signup(req, res, body) {
  if (await tooMany(req, 'signup', 10)) return send(res, 429, SLOW)
  const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : '', email = emailOf(body)
  if (!name || name.length > 80) return send(res, 400, { error: 'Please enter your name.' })
  if (!isEmail(email) || email.length > 120) return send(res, 400, { error: 'Please enter a valid email.' })
  if (badPassword(body.password)) return send(res, 400, { error: 'Use a password of 8 to 128 characters.' })
  const password = await hashPassword(body.password)
  if (byEmail.has(email)) return send(res, 409, { error: 'There is already an account with this email. Please log in.' })
  const user = { id: randomUUID(), name, email, password, date: new Date().toISOString() }
  if (!(await record({ type: 'user', user }))) return send(res, 409, { error: 'There is already an account with this email. Please log in.' })
  signedIn(res, users.get(user.id), 201)
}
async function login(req, res, body) {
  const email = emailOf(body)
  if (await tooMany(req, 'login', 30) || await tooMany(req, 'login-email', 10, email)) return send(res, 429, SLOW)
  const user = byEmail.get(email)
  if (badPassword(body.password) || !(await passwordMatches(body.password, user?.password))) return send(res, 401, { error: 'That email and password do not match.' })
  if (user.blocked) return send(res, 403, { error: 'This account is blocked. Please contact us.' })
  signedIn(res, user)
}
const logout = (req, res) => send(res, 200, { account: null }, cookie('', 0))
async function forgot(req, res, body) {
  if (!mail || !SITE_URL) return send(res, 503, { error: 'Password reset by email is not available yet. Please contact us and we will help.' })
  const email = emailOf(body)
  if (await tooMany(req, 'forgot', 10) || await tooMany(req, 'forgot-email', 3, email)) return send(res, 429, SLOW)
  send(res, 200, { ok: true }) // same answer whether or not the account exists
  const user = byEmail.get(email)
  if (user && !user.blocked) deliver('a password reset link', {
    to: user.email, subject: 'Reset your Aiwah password',
    text: `Use this link within one hour to choose a new password:\n\n${SITE_URL}/reset#${makeToken('reset', user, 3600000)}\n\nIf you did not ask for this, ignore this email. Your password stays the same.`,
  })
}
async function reset(req, res, body) {
  if (await tooMany(req, 'reset', 10)) return send(res, 429, SLOW)
  if (badPassword(body.password)) return send(res, 400, { error: 'Use a password of 8 to 128 characters.' })
  const expired = { error: 'This link has expired or was already used. Please ask for a new one.' }
  if (!userFrom('reset', body.token)) return send(res, 400, expired)
  const password = await hashPassword(body.password)
  const user = userFrom('reset', body.token) // again: another tab may have used the link meanwhile
  if (!user) return send(res, 400, expired)
  await record({ type: 'password', id: user.id, password, date: new Date().toISOString() })
  signedIn(res, users.get(user.id))
}

const hash = (s) => createHash('sha256').update(s).digest()

// Owner panel (/admin). Changing ADMIN_PASSWORD signs every device out.
const WEEK = 7 * 86400000
const owner = () => ({ id: 'owner', password: process.env.ADMIN_PASSWORD })
const adminReady = () => (process.env.ADMIN_PASSWORD ?? '').length >= 12
const isOwner = (req) => adminReady() && validToken('admin', owner(), readCookie(req, 'admin'))
const adminCookie = (value, age) => ({ 'Set-Cookie': `admin=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${SECURE}` })
const ADMIN_OFF = { error: `The admin panel is off. Set ADMIN_PASSWORD (12 characters or more) in ${process.env.VERCEL ? 'the Vercel project settings, then redeploy' : 'the .env file, then restart'}.` }

// ponytail: sends everything in one reply. Add paging when there are several thousand orders.
const adminData = (extra) => ({
  ...extra,
  orders: [...orders.values()].reverse(),
  products: [...products.values()],
  users: [...users.values()].reverse().map(({ password, ...u }) => u),
  alerts: mail ? ORDER_EMAIL : null,
})
async function adminLogin(req, res, body) {
  if (!adminReady()) return send(res, 503, ADMIN_OFF)
  if (await tooMany(req, 'admin', 10)) return send(res, 429, SLOW)
  if (typeof body.password !== 'string' || !timingSafeEqual(hash(body.password), hash(process.env.ADMIN_PASSWORD))) return send(res, 401, { error: 'That password is not right.' })
  send(res, 200, adminData(), adminCookie(makeToken('admin', owner(), WEEK), WEEK / 1000))
}
const adminLogout = (req, res) => send(res, 200, { ok: true }, adminCookie('', 0))
const ownerOnly = (route) => (req, res, body) => {
  if (!adminReady()) return send(res, 503, ADMIN_OFF)
  return isOwner(req) ? route(req, res, body) : send(res, 401, { error: 'Please sign in again.' })
}
const bad = (res, error = 'Invalid request.') => send(res, 400, { error })
const now = () => new Date().toISOString()

async function adminOrder(req, res, { id, status, delivery }) {
  const order = orders.get(id)
  if (!order) return bad(res)
  if (status !== undefined) {
    if (!statuses.includes(status)) return bad(res)
    await record({ type: 'status', id, status, date: now() })
  } else {
    if (deliveryFee(order.area) != null) return bad(res, 'The delivery charge for this area is fixed.')
    if (!Number.isInteger(delivery) || delivery < 0 || delivery > 100000) return bad(res, 'Enter the delivery charge in whole rupees.')
    await record({ type: 'fee', id, delivery, date: now() })
  }
  send(res, 200, adminData())
}

const builtIn = new Set(catalog.flatMap((p) => p.images))
const isUpload = (s) => /^\/uploads\/[0-9a-f]{32}\.(webp|png|jpg)$/.test(s)
const isImage = async (s) => typeof s === 'string' && (builtIn.has(s) || (isUpload(s) && await store.hasPhoto(s)))
async function adminProduct(req, res, body) {
  const p = {}
  for (const [field, label, max, required] of [['name', 'name', 80, true], ['size', 'size', 30, true], ['note', 'short note', 40], ['desc', 'description', 1000, true]]) {
    p[field] = typeof body[field] === 'string' ? body[field].trim() : ''
    if (required && !p[field]) return bad(res, `Please enter the ${label}.`)
    if (p[field].length > max) return bad(res, `The ${label} is too long (${max} characters at most).`)
  }
  if (!Object.hasOwn(categories, body.cat)) return bad(res, 'Please choose a category.')
  if (body.price !== null && !(Number.isInteger(body.price) && body.price > 0 && body.price <= 1000000)) return bad(res, 'Enter the price in whole rupees, or leave it empty for “Ask for price”.')
  if (!/^#[0-9a-f]{6}$/i.test(body.tone)) return bad(res, 'Please choose a colour.')
  if (!['live', 'soldout', 'hidden'].includes(body.state)) return bad(res)
  if (!Array.isArray(body.images) || !body.images.length || body.images.length > 8 || (await Promise.all(body.images.map(isImage))).includes(false)) return bad(res, 'Add between 1 and 8 photos.')
  let id = body.id
  if (id === undefined) {
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'product'
    id = slug
    for (let n = 2; products.has(id) || id === 'new'; n++) id = `${slug}-${n}`
  } else if (!products.has(id)) return bad(res, 'This product was deleted.')
  await record({ type: 'product', date: now(), product: { id, ...p, cat: body.cat, unit: body.cat === 'platters' ? 'per platter' : 'per pack', price: body.price, tone: body.tone, state: body.state, images: body.images } })
  send(res, 200, adminData({ id }))
}
async function adminProductDelete(req, res, { id }) {
  if (!products.has(id)) return bad(res)
  await record({ type: 'product-delete', id, date: now() })
  send(res, 200, adminData())
}

async function adminUser(req, res, { id, action }) {
  const user = users.get(id)
  if (!user) return bad(res)
  if (action === 'block' || action === 'unblock') await record({ type: 'block', id, blocked: action === 'block', date: now() })
  else if (action === 'delete') { await store.erase(id); await sync() } // its data is really removed; orders stay, as sales records
  else if (action === 'link' && !user.blocked) return send(res, 200, adminData({ token: makeToken('reset', user, 3600000) }))
  else return bad(res)
  send(res, 200, adminData())
}

// The type comes from the bytes, never from the sender.
// ponytail: photos no product uses any more stay stored. Sweep them if they ever take up much room.
const kind = (b) => (b.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg' : b.subarray(0, 4).toString('hex') === '89504e47' ? 'png' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null)
async function adminImage(req, res) {
  let bytes
  try { bytes = await read(req, 4000000) } catch { return send(res, 413, { error: 'This photo is too large.' }) }
  const ext = kind(bytes)
  if (!ext) return bad(res, 'Use a JPG, PNG or WebP photo.')
  const image = `/uploads/${hash(bytes).toString('hex').slice(0, 32)}.${ext}`
  await store.savePhoto(image, bytes)
  send(res, 200, { image })
}
async function upload(res, path) {
  const bytes = isUpload(path) && await store.photo(path)
  if (!bytes) return send(res, 404, 'Not found')
  // s-maxage lets Vercel's network keep the photo, so the database is asked about once per region.
  res.writeHead(200, { 'Content-Type': types[extname(path)], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' })
  res.end(bytes)
}

const posts = { '/api/orders': createOrder, '/api/signup': signup, '/api/login': login, '/api/logout': logout, '/api/forgot': forgot, '/api/reset': reset,
  '/api/admin/login': adminLogin, '/api/admin/logout': adminLogout, '/api/admin/order': ownerOnly(adminOrder), '/api/admin/product': ownerOnly(adminProduct),
  '/api/admin/product-delete': ownerOnly(adminProductDelete), '/api/admin/user': ownerOnly(adminUser) }
const gets = { '/api/me': me, '/api/products': (req, res) => send(res, 200, { products: onSale() }), '/api/admin': ownerOnly((req, res) => send(res, 200, adminData())) }
const elsewhere = (req) => ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])
async function post(req, res, route) {
  // JSON only and same site only, so another website cannot act for a logged-in customer.
  if (!req.headers['content-type']?.startsWith('application/json') || elsewhere(req)) return send(res, 415, { error: 'Invalid request.' })
  let body
  try { body = JSON.parse(await read(req)) } catch {}
  if (!body || typeof body !== 'object') return send(res, 400, { error: 'Invalid request.' })
  return route(req, res, body)
}

/** Handles the order, account and admin routes and passes anything else to next(). Also used by the Vite dev server. */
export function handler(req, res, next) {
  const path = req.url.split('?')[0]
  const work = path.startsWith('/uploads/') ? () => upload(res, path)
    : path === '/api/admin/image' && req.method === 'POST' && !elsewhere(req) ? async () => ownerOnly(adminImage)(req, res)
    : Object.hasOwn(gets, path) && req.method === 'GET' ? async () => gets[path](req, res)
    : Object.hasOwn(posts, path) && req.method === 'POST' ? () => post(req, res, posts[path]) : null
  if (!work) return path.startsWith('/api/') ? send(res, 404, { error: 'Not found.' }) : next()
  return ready().then(work).catch((e) => { console.error(e); if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' }) })
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' }
function site(req, res) {
  const dist = join(root, 'dist')
  let path
  try { path = resolve(dist, '.' + decodeURIComponent(req.url.split('?')[0])) } catch { return send(res, 400, 'Bad request') }
  const isFile = path.startsWith(dist + sep) && statSync(path, { throwIfNoEntry: false })?.isFile()
  if (!isFile && extname(path)) return send(res, 404, 'Not found')
  const name = isFile ? path : join(dist, 'index.html') // page routes are handled in the browser
  res.writeHead(200, { 'Content-Type': types[extname(name)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "frame-ancestors 'self'", 'Cache-Control': name.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' })
  createReadStream(name).on('error', () => res.destroy()).pipe(res)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000
  createServer((req, res) => handler(req, res, () => site(req, res))).listen(port, () => console.log(`Aiwah is running on http://localhost:${port}`))
}
