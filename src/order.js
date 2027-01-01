import { OUTSIDE, deliveryFee, isArea } from './delivery.js'

export const MAX_QTY = 99
export const PHONE = '923174050432'
export const EMAIL = 'info@aiwahfoods.com'

export const pkr = (n) => `PKR ${n.toLocaleString('en-US')}`
export const waLink = (text, to = PHONE) => `https://wa.me/${to}?text=${encodeURIComponent(text)}`
/** One spelling per phone: 0300 1234567, +92 300 1234567 and 0092... all become 923001234567. */
export const phoneKey = (phone) => phone.replace(/\D/g, '').replace(/^00/, '').replace(/^(0|92)?(?=3\d{9}$)/, '92')

/** Cart after setting one line. Quantities are clamped to 0..MAX_QTY; 0 removes the line. */
export function setLine(cart, id, qty) {
  const n = Math.min(MAX_QTY, Math.max(0, Math.trunc(Number(qty)) || 0))
  const { [id]: _, ...rest } = cart
  return n ? { ...cart, [id]: n } : rest
}

/** Resolve a stored {id: qty} cart against the catalogue, dropping unknown, unpriced or sold-out items. */
export function cartLines(cart, products) {
  return products
    .filter((p) => p.price != null && p.state !== 'soldout' && Number.isInteger(cart[p.id]) && cart[p.id] > 0)
    .map((p) => ({ id: p.id, name: p.name, price: p.price, qty: Math.min(MAX_QTY, cart[p.id]) }))
}

export const total = (lines) => lines.reduce((sum, l) => sum + l.price * l.qty, 0)

export const feeText = (fee) => (fee == null ? 'to be confirmed' : fee === 0 ? 'Free' : pkr(fee))

/** What the customer pays in cash, as text. */
export const due = (o) => (o.delivery == null ? `${pkr(total(o.lines))} + delivery` : pkr(total(o.lines) + o.delivery))

export const place = (o) => [o.house, o.street, o.area !== OUTSIDE && o.area, [o.city, o.postcode].filter(Boolean).join(' '), o.landmark && `near ${o.landmark}`].filter(Boolean).join(', ')

export function orderMessage(o) {
  return [
    `Aiwah order ${o.id}`,
    '',
    ...o.lines.map((l) => `${l.qty} x ${l.name} = ${pkr(l.price * l.qty)}`),
    `Subtotal: ${pkr(total(o.lines))}`,
    `Delivery: ${feeText(o.delivery)}`,
    `To collect: ${due(o)}`,
    'Payment: cash on delivery',
    '',
    `Name: ${o.name}`,
    `Phone: ${o.phone}`,
    ...(o.phone2 ? [`Second phone: ${o.phone2}`] : []),
    ...(o.email ? [`Email: ${o.email}`] : []),
    `Address: ${place(o)}`,
    ...(o.notes ? [`Notes: ${o.notes}`] : []),
  ].join('\n')
}

export const PLATTER_CITY = 'Cooked platters are delivered in Lahore only. Please remove them from your cart, or choose a Lahore area.'
/** Cooked food does not travel: true when any line is a platter. */
export const hasPlatter = (lines, products) => lines.some((l) => products.find((p) => p.id === l.id)?.cat === 'platters')

// field: [label, longest value, required]
const fields = {
  name: ['full name', 80, true],
  phone: ['phone number', 16, true],
  phone2: ['second phone number', 16],
  email: ['email', 120],
  house: ['house or flat number', 60, true],
  street: ['street, block or sector', 120, true],
  landmark: ['landmark', 100],
  city: ['city', 60],
  postcode: ['postal code', 10],
  notes: ['notes', 300],
}
export const isEmail = (s) => /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(s)
const isPhone = (s) => /^\+?[0-9 -]+$/.test(s) && /^\d{10,13}$/.test(s.replace(/\D/g, ''))

/** Check an untrusted order. Prices always come from the catalogue, never from the request. */
export function checkOrder(body, products) {
  const fail = (error, status = 400) => ({ error, status })
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('Invalid order.')
  const order = {}
  for (const [field, [label, max, required]] of Object.entries(fields)) {
    const value = typeof body[field] === 'string' ? body[field].replace(/\s+/g, ' ').trim() : ''
    if (!value && required) return fail(`Please enter your ${label}.`)
    if (value.length > max) return fail(`Your ${label} is too long.`)
    if (value) order[field] = value
  }
  if (!isPhone(order.phone)) return fail('Please enter a valid phone number.')
  if (order.phone2 && !isPhone(order.phone2)) return fail('Please enter a valid second phone number, or leave it empty.')
  if (order.email && !isEmail(order.email)) return fail('Please enter a valid email, or leave it empty.')
  if (!isArea(body.area)) return fail('Please choose your area.')
  order.area = body.area
  if (order.area !== OUTSIDE) order.city = 'Lahore'
  else if (!order.city) return fail('Please enter your city.')
  else if (/\blahore\b|لاہور|لاهور/i.test(order.city)) return fail('For a Lahore address, please choose your area from the list.')
  const items = body.items && typeof body.items === 'object' ? body.items : {}
  const lines = cartLines(items, products)
  if (!lines.length) return fail('Your cart is empty.')
  if (lines.length !== Object.keys(items).length || lines.some((l) => l.qty !== items[l.id]) || total(lines) !== body.total)
    return fail('Prices or products have changed. Please refresh the page and check your cart.', 409)
  if (hasPlatter(lines, products) && order.area === OUTSIDE) return fail(PLATTER_CITY)
  const delivery = deliveryFee(order.area)
  if (body.delivery !== delivery) return fail('The delivery charge has changed. Please refresh the page and check your order.', 409)
  return { order: { ...order, lines, delivery, payment: 'cash on delivery' } }
}
