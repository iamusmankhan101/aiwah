import test from 'node:test'
import assert from 'node:assert/strict'
import { OUTSIDE, deliveryFee, zones } from './delivery.js'
import { setLine, cartLines, total, orderMessage, waLink, checkOrder, due, phoneKey } from './order.js'

const products = [{ id: 'a', name: 'A & B', price: 800 }, { id: 'b', name: 'B', price: 1200 }, { id: 'x', name: 'X', price: null }]

test('setLine clamps, removes and rejects junk', () => {
  assert.deepEqual(setLine({}, 'a', 2), { a: 2 })
  assert.deepEqual(setLine({ a: 2, b: 1 }, 'a', 0), { b: 1 })
  assert.deepEqual(setLine({ a: 2 }, 'a', 500), { a: 99 })
  assert.deepEqual(setLine({ a: 2 }, 'a', 'junk'), {})
})

test('cartLines ignores unknown, unpriced and tampered lines', () => {
  const lines = cartLines({ a: 2, b: 1, x: 3, gone: 1 }, products)
  assert.equal(total(lines), 2800)
  assert.equal(total(cartLines({ a: -5, b: '3' }, products)), 0)
})

test('order message survives the WhatsApp link', () => {
  const msg = orderMessage({ id: 'AW-1', lines: cartLines({ a: 2 }, products), name: 'N', phone: '0', house: '5 & 6', street: 'St #2', city: 'Lahore' })
  assert.match(msg, /2 x A & B = PKR 1,600/)
  assert.equal(new URL(waLink(msg)).searchParams.get('text'), msg)
})

test('checkOrder accepts a good order and refuses bad or tampered ones', () => {
  const good = { name: ' N ', phone: '0300 1234567', house: 'House 5', street: 'Street 2', area: 'DHA Phase 5', items: { a: 2 }, total: 1600, delivery: 200 }
  const { order } = checkOrder(good, products)
  assert.equal(order.name, 'N')
  assert.equal(total(order.lines), 1600)
  assert.equal(order.delivery, 200)
  for (const bad of [{ total: 1 }, { delivery: 0 }, { delivery: null }, { area: 'Askari 11' }, { area: 'Atlantis' }, { area: OUTSIDE, delivery: null }, { area: OUTSIDE, city: 'Lahore', delivery: null }, { items: { a: 2, x: 1 } }, { items: { a: 500 }, total: 79200 }, { items: {} }, { phone: 'call me' }, { phone: '----------' }, { house: '  ' }, { street: '' }, { phone2: 'x' }, { email: 'nope' }, { email: 'a@b.com, c@d.com' }, { landmark: 'x'.repeat(101) }, { name: 'x'.repeat(81) }])
    assert.ok(checkOrder({ ...good, ...bad }, products).error, JSON.stringify(bad))
  assert.ok(checkOrder(null, products).error)
})

test('platters go to Lahore only, packs go anywhere', () => {
  const menu = [{ id: 'pack', name: 'Pack', price: 800, cat: 'packs' }, { id: 'lamb', name: 'Lamb', price: 1800, cat: 'platters' }]
  const order = (area, city, items, total) => checkOrder({ name: 'N', phone: '03001234567', house: 'House 5', street: 'Street 2', area, city, items, total, delivery: deliveryFee(area) }, menu)
  assert.equal(order('Gulberg', undefined, { lamb: 1 }, 1800).order.city, 'Lahore')
  assert.match(order(OUTSIDE, 'Karachi', { lamb: 1, pack: 1 }, 2600).error, /Lahore only/)
  assert.ok(order(OUTSIDE, 'Karachi', { pack: 1 }, 800).order)
})

test('delivery charge follows the distance bands', () => {
  const lines = [{ id: 'a', name: 'A', price: 800, qty: 2 }]
  const pay = (area) => due({ lines, delivery: deliveryFee(area) })
  assert.equal(pay('Askari 11'), 'PKR 1,600')
  assert.equal(pay('DHA Phase 6'), 'PKR 1,800')
  assert.equal(pay('Gulberg'), 'PKR 1,900')
  assert.equal(pay('Johar Town'), 'PKR 1,950')
  assert.equal(pay('Bahria Town'), 'PKR 2,000')
  assert.equal(pay(OUTSIDE), 'PKR 1,600 + delivery')
  const all = zones.flatMap((z) => z.areas)
  assert.equal(new Set(all).size, all.length, 'no area is listed twice')
})

test('one customer, however the phone is typed', () => {
  for (const p of ['0300 1234567', '+92 300 1234567', '0092-300-1234567', '3001234567']) assert.equal(phoneKey(p), '923001234567')
  assert.equal(phoneKey('042 35761234'), '04235761234')
})

test('sold-out products cannot be in a cart', () => assert.deepEqual(cartLines({ a: 1 }, [{ id: 'a', name: 'A', price: 5, state: 'soldout' }]), []))
