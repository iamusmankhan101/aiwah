import { createContext, useContext, useEffect, useState } from 'react'
import { products } from './products.js'
import { cartLines, setLine } from './order.js'

function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key))
      if (saved && typeof saved === 'object' && Array.isArray(saved) === Array.isArray(initial)) return saved
    } catch {}
    return initial
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch {} // private mode / full: keep working in memory
  }, [key, value])
  return [value, setValue]
}

/** Ask the server: GET without a body, POST with one (an object, or a photo). Returns the reply, or throws an Error with a message fit to show. */
export async function api(path, body) {
  let res
  const photo = body instanceof Blob
  try {
    res = await fetch(path, {
      signal: AbortSignal.timeout(photo ? 90000 : 20000),
      ...(body && { method: 'POST', headers: { 'Content-Type': photo ? body.type : 'application/json' }, body: photo ? body : JSON.stringify(body) }),
    })
  } catch { throw new Error('We could not reach the shop. Check your connection and try again.') }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Object.assign(new Error(data?.error ?? 'Something went wrong. Please try again.'), { status: res.status })
  return data
}

const Store = createContext()
export const useStore = () => useContext(Store)

export function StoreProvider({ children }) {
  const [cart, setCart] = useStored('aiwah.cart', {})
  const [loved, setLoved] = useStored('aiwah.loved', [])
  const [guestOrders, setGuestOrders] = useStored('aiwah.orders', [])
  const [account, setAccount] = useState() // undefined while checking, null for guests
  useEffect(() => {
    fetch('/api/me').then((r) => r.json()).then((d) => setAccount(d.account ?? null)).catch(() => setAccount(null))
  }, [])
  const lines = cartLines(cart, products)
  return (
    <Store.Provider value={{
      lines, loved, account, setAccount,
      orders: account ? account.orders : guestOrders,
      count: lines.reduce((n, l) => n + l.qty, 0),
      qtyOf: (id) => lines.find((l) => l.id === id)?.qty ?? 0,
      setQty: (id, qty) => setCart((c) => setLine(c, id, qty)),
      toggleLoved: (id) => setLoved((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])),
      // Account orders stay on the server, never in the browser's storage, in case the device is shared.
      placeOrder: (order) => {
        if (account) setAccount((a) => ({ ...a, orders: [order, ...a.orders] }))
        else setGuestOrders((o) => [order, ...o])
        setCart({})
      },
    }}>
      {children}
    </Store.Provider>
  )
}
