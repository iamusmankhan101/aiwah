import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { categories, imageUrl } from './products.js'
import { due, feeText, phoneKey, pkr, place, total, waLink } from './order.js'
import { deliveryFee } from './delivery.js'
import { api } from './store.jsx'
import { Icon } from './ui.jsx'
import './admin.css'

const sections = {
  orders: ['Orders', 'bag', Orders],
  products: ['Products', 'box', Products],
  customers: ['Customers', 'users', Customers],
  users: ['Users', 'user', Users],
}
const statusText = { new: 'New', confirmed: 'Confirmed', delivered: 'Delivered', cancelled: 'Cancelled' }
const stateText = { live: 'On sale', soldout: 'Sold out', hidden: 'Hidden' }
const when = (date, time = true) => new Date(date).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', ...(time && { hour: 'numeric', minute: '2-digit', hour12: true }) })
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const matches = (q, ...fields) => fields.filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase())
const byPhone = (q, phone) => q.replace(/\D/g, '').length > 3 && phoneKey(phone).includes(q.replace(/\D/g, '').replace(/^0+/, ''))

export default function Admin() {
  const { section = 'orders', id } = useParams()
  const [data, setData] = useState() // undefined while loading, null when signed out
  const [error, setError] = useState()
  const turn = useRef(0) // a slow refresh must not undo a newer change

  async function load() {
    const mine = ++turn.current
    try {
      const fresh = await api('/api/admin')
      if (mine === turn.current) { setData(fresh); setError() }
    } catch (e) {
      if (mine !== turn.current) return
      if (e.status === 401) setData(null)
      else setError(e.message)
    }
  }
  async function act(action, body) {
    turn.current++
    try {
      const fresh = await api(`/api/admin/${action}`, body)
      if (fresh.orders) { turn.current++; setData(fresh) }
      return fresh
    } catch (e) {
      if (e.status === 401 && action !== 'login') setData(null)
      throw e
    }
  }
  useEffect(() => {
    load()
    const refresh = () => document.hidden || load()
    const timer = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])

  const fresh = data?.orders.filter((o) => o.status === 'new').length
  const head = <><title>{`${fresh ? `(${fresh}) ` : ''}${sections[section]?.[0] ?? 'Admin'} | Aiwah admin`}</title><meta name="robots" content="noindex" /></>
  if (!Object.hasOwn(sections, section)) return <Navigate to="/admin" replace />
  if (!data) return <div className="adm-login">{head}<div className="logo" role="img" aria-label="Aiwah" />{data === null ? <SignIn act={act} /> : <p role="status">{error ?? 'Loading...'}</p>}</div>
  const Section = sections[section][2]
  // In the sidebar on a desktop, under the list on a phone; CSS shows one of the two.
  const foot = <div className="adm-foot"><a href="/">View shop</a><button onClick={() => act('logout', {}).then(() => setData(null), (e) => setError(e.message))}>Sign out</button></div>
  return (
    <div className={`adm ${id ? 'open' : ''}`}>
      {head}
      <nav aria-label="Admin">
        <a href="/" className="logo" aria-label="Aiwah, view shop" />
        {Object.entries(sections).map(([key, [label, icon]]) => (
          <NavLink key={key} to={`/admin/${key}`} className={key === section ? 'active' : ''}>
            <Icon name={icon} /><span>{label}</span>{key === 'orders' && fresh > 0 && <b aria-label={`${fresh} new`}>{fresh}</b>}
          </NavLink>
        ))}
        {foot}
      </nav>
      {error && <p className="adm-offline" role="alert">Not up to date: {error}</p>}
      <Section key={section} data={data} id={id} act={act} />
      {foot}
    </div>
  )
}

/** Runs one server action at a time and keeps its error for display. */
function useRun() {
  const [state, setState] = useState({})
  const run = async (job) => {
    if (state.busy) return
    setState({ busy: true })
    try { setState({ done: (await job()) ?? true }) } catch (e) { setState({ error: e.message }) }
  }
  return [state, run]
}
const Problem = ({ state }) => state.error && <p className="error" role="alert">{state.error}</p>

function SignIn({ act }) {
  const [state, run] = useRun()
  return (
    <form onSubmit={(e) => { e.preventDefault(); const password = new FormData(e.currentTarget).get('password'); run(() => act('login', { password })) }}>
      <h1>Admin</h1>
      <input type="text" name="username" autoComplete="username" value="aiwah" readOnly hidden />
      <label>Password<input type="password" name="password" autoComplete="current-password" required autoFocus /></label>
      <Problem state={state} />
      <button className="pill" disabled={state.busy}>{state.busy ? 'Signing in...' : 'Sign in'}</button>
    </form>
  )
}

// List on the left, the chosen item on the right. On a phone, one at a time.
const Panes = ({ title, side, list, empty, id, back, children }) => (
  <>
    <section className="adm-list" aria-label={title}>
      <header><h1>{title}</h1>{side}</header>
      {list.length ? <ul>{list}</ul> : <p className="adm-empty">{empty}</p>}
    </section>
    <main className="adm-item" key={id}>
      {id && <Link className="adm-back" to={back}><Icon name="back" />{title}</Link>}
      {children ?? <p className="adm-empty">{id ? 'This one no longer exists.' : 'Choose one from the list.'}</p>}
    </main>
  </>
)
const Row = ({ to, children }) => <li><NavLink to={to}>{children}</NavLink></li>
const Find = ({ q, setQ, label }) => <input className="adm-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={label} aria-label={label} />
const Filters = ({ value, set, options }) => (
  <div className="adm-filters" role="group" aria-label="Show">
    {options.map(([key, label, n]) => <button key={key} aria-pressed={value === key} onClick={() => set(key)}>{label} <small>{n}</small></button>)}
  </div>
)
const Contact = ({ phone, email }) => (
  <p className="adm-contact">
    {phone && <><a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>Call {phone}</a><a href={waLink('', phoneKey(phone))} target="_blank" rel="noreferrer">WhatsApp</a></>}
    {email && <a href={`mailto:${email}`}>{email}</a>}
  </p>
)
const OrderRows = ({ orders }) => (
  <ul className="adm-orders">{orders.map((o) => <Row key={o.id} to={`/admin/orders/${o.id}`}><b>{o.id}</b><span className={`adm-tag ${o.status}`}>{statusText[o.status]}</span><small>{when(o.date, false)}</small><span>{due(o)}</span></Row>)}</ul>
)

/** Two taps, so nothing is removed by accident. */
function Confirm({ label, sure, onConfirm, busy }) {
  const [asked, setAsked] = useState(false)
  return asked
    ? <span className="adm-sure"><span>{sure}</span><button type="button" className="adm-danger" disabled={busy} onClick={onConfirm}>{label}</button><button type="button" autoFocus onClick={() => setAsked(false)}>Keep</button></span>
    : <button type="button" className="adm-danger" onClick={() => setAsked(true)}>{label}</button>
}

function Orders({ data, id, act }) {
  const [filter, setFilter] = useState('')
  const [q, setQ] = useState('')
  const found = data.orders.filter((o) => matches(q, o.id, o.name, o.phone, o.phone2, o.email, place(o)) || byPhone(q, o.phone))
  const order = data.orders.find((o) => o.id === id)
  return (
    <Panes
      title="Orders" back="/admin/orders" id={id}
      side={<>
        <Find q={q} setQ={setQ} label="Name, phone, area or order number" />
        <Filters value={filter} set={setFilter} options={[['', 'All', found.length], ...Object.entries(statusText).map(([s, label]) => [s, label, found.filter((o) => o.status === s).length])]} />
        {!data.alerts && <p className="adm-note">Order emails are off. Add SMTP_PASSWORD to the site settings to turn them on.</p>}
      </>}
      list={found.filter((o) => !filter || o.status === filter).map((o) => (
        <Row key={o.id} to={`/admin/orders/${o.id}`}>
          <b>{o.name}</b><span className={`adm-tag ${o.status}`}>{statusText[o.status]}</span>
          <small>{o.id}, {when(o.date)}</small><span>{due(o)}</span>
        </Row>
      ))}
      empty={data.orders.length ? 'No orders match.' : 'No orders yet. New ones appear here by themselves.'}
    >
      {order && <OrderItem order={order} act={act} />}
    </Panes>
  )
}

function OrderItem({ order: o, act }) {
  const [state, run] = useRun()
  return (
    <>
      <h2>{o.id}</h2>
      <p>{when(o.date)}</p>
      <div className="adm-steps" role="group" aria-label="Order status">
        {Object.entries(statusText).map(([s, label]) => <button key={s} aria-pressed={o.status === s} disabled={state.busy} onClick={() => o.status !== s && run(() => act('order', { id: o.id, status: s }))}>{label}</button>)}
      </div>
      <Problem state={state} />
      <h3>Deliver to</h3>
      <p><Link to={`/admin/customers/${phoneKey(o.phone)}`}><b>{o.name}</b></Link><br />{place(o)}</p>
      {o.notes && <p className="adm-note">{o.notes}</p>}
      <Contact phone={o.phone} email={o.email} />
      {o.phone2 && <Contact phone={o.phone2} />}
      <h3>Items</h3>
      <table>
        <tbody>
          {o.lines.map((l) => <tr key={l.id}><td>{l.qty} x {l.name}</td><td>{pkr(l.price * l.qty)}</td></tr>)}
          <tr><td>Delivery</td><td>{feeText(o.delivery)}</td></tr>
        </tbody>
        <tfoot><tr><td>Cash to collect</td><td>{due(o)}</td></tr></tfoot>
      </table>
      {deliveryFee(o.area) == null && (
        <form className="adm-inline" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('delivery'); run(() => act('order', { id: o.id, delivery: Number(v) })) }}>
          <label>Delivery charge agreed with the customer, PKR<input name="delivery" type="number" inputMode="numeric" min="0" max="100000" step="1" required defaultValue={o.delivery ?? ''} /></label>
          <button disabled={state.busy}>Save charge</button>
        </form>
      )}
    </>
  )
}

function Products({ data, id, act }) {
  const [q, setQ] = useState('')
  const product = data.products.find((p) => p.id === id)
  return (
    <Panes
      title="Products" back="/admin/products" id={id}
      side={<><Link className="pill adm-new" to="/admin/products/new"><Icon name="plus" />Add product</Link><Find q={q} setQ={setQ} label="Search products" /></>}
      list={data.products.filter((p) => matches(q, p.name, p.note, categories[p.cat])).map((p) => (
        <Row key={p.id} to={`/admin/products/${p.id}`}>
          <img src={imageUrl(p.images[0])} alt="" style={{ background: p.tone }} />
          <b>{p.name}</b><span className={`adm-tag ${p.state}`}>{stateText[p.state]}</span>
          <small>{categories[p.cat]}, {p.size}</small><span>{p.price == null ? 'Ask for price' : pkr(p.price)}</span>
        </Row>
      ))}
      empty={data.products.length ? 'No products match.' : 'No products yet.'}
    >
      {(product || id === 'new') && <ProductForm product={product} act={act} />}
    </Panes>
  )
}

/** Shrink a photo before upload, which also drops its location data. Cut-outs keep their transparent background. */
async function shrink(file, longest = 1400) {
  const photo = await createImageBitmap(file).catch(() => { throw new Error(`${file.name} is not a photo we can read. Use JPG, PNG or WebP.`) })
  const scale = Math.min(1, longest / Math.max(photo.width, photo.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) })
  const ctx = canvas.getContext('2d')
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height)
  const clear = ctx.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v < 250)
  const small = await new Promise((ok) => canvas.toBlob(ok, clear ? 'image/webp' : 'image/jpeg', 0.86))
  return small.size > 3500000 ? shrink(file, longest * 0.7) : small // Safari saves cut-outs as PNG, which can be too large to upload
}

function ProductForm({ product, act }) {
  const navigate = useNavigate()
  const p = product ?? { name: '', size: '', note: '', desc: '', cat: 'packs', price: null, tone: '#f4bf2a', state: 'live', images: [] }
  const [images, setImages] = useState(p.images)
  const added = useLocation().state?.saved
  const [state, run] = useRun()
  const [photo, addPhotos] = useRun()
  function save(e) {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    run(async () => {
      const { id } = await act('product', { ...form, id: product?.id, price: form.price === '' ? null : Number(form.price), images })
      if (!product) navigate(`/admin/products/${id}`, { replace: true, state: { saved: true } })
    })
  }
  const pick = (e) => {
    const files = [...e.target.files]
    e.target.value = ''
    addPhotos(async () => {
      for (const file of files) {
        const { image } = await act('image', await shrink(file))
        setImages((list) => (list.includes(image) ? list : [...list, image]))
      }
    })
  }
  return (
    <form className="adm-form" onSubmit={save}>
      <h2>{product ? p.name : 'New product'}</h2>
      <fieldset>
        <legend>Photos</legend>
        <ul className="adm-photos">
          {images.map((src, i) => (
            <li key={src}>
              <img src={imageUrl(src)} alt={`Photo ${i + 1}`} />
              {i === 0 ? <span>Main photo</span> : <button type="button" onClick={() => setImages([src, ...images.filter((x) => x !== src)])}>Make main</button>}
              <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setImages(images.filter((x) => x !== src))}>Remove</button>
            </li>
          ))}
          {images.length < 8 && <li className="adm-add"><label><Icon name="plus" />{photo.busy ? 'Uploading...' : 'Add photos'}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photo.busy} onChange={pick} /></label></li>}
        </ul>
        <Problem state={photo} />
      </fieldset>
      <label className="wide">Name<input name="name" defaultValue={p.name} required maxLength="80" /></label>
      <label>Price in PKR<input name="price" type="number" inputMode="numeric" min="1" max="1000000" step="1" defaultValue={p.price ?? ''} /><small>Leave empty to show “Ask for price”.</small></label>
      <label>Availability<select name="state" defaultValue={p.state}>{Object.entries(stateText).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
      <label>Category<select name="cat" defaultValue={p.cat}>{Object.entries(categories).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select><small>Platters can only be ordered in Lahore.</small></label>
      <label>Size or servings<input name="size" defaultValue={p.size} required maxLength="30" placeholder="500 g" /></label>
      <label>Short note<input name="note" defaultValue={p.note} maxLength="40" placeholder="Half steamed" /></label>
      <label>Card colour<input name="tone" type="color" defaultValue={p.tone} /></label>
      <label className="wide">Description<textarea name="desc" rows="4" defaultValue={p.desc} required maxLength="1000" /></label>
      <div className="adm-save wide">
        <button className="pill" disabled={state.busy || photo.busy}>{state.busy ? 'Saving...' : product ? 'Save changes' : 'Add product'}</button>
        {(state.done || (added && !state.busy && !state.error)) && <span role="status">Saved</span>}
        <Problem state={state} />
      </div>
      {product && <div className="wide adm-end"><Confirm label="Delete product" sure="Delete it for good? Past orders keep it." busy={state.busy} onConfirm={() => run(async () => { await act('product-delete', { id: p.id }); navigate('/admin/products', { replace: true }) })} /></div>}
    </form>
  )
}

/** Everyone who has ordered, one entry per phone number. Orders come newest first. */
function customersOf(orders) {
  const all = new Map()
  for (const o of orders) {
    const id = phoneKey(o.phone)
    if (!all.has(id)) all.set(id, { id, name: o.name, phone: o.phone, orders: [], spent: 0, emails: new Set(), places: new Set() })
    const c = all.get(id)
    c.orders.push(o)
    c.places.add(place(o))
    if (o.email) c.emails.add(o.email)
    if (o.status === 'delivered') c.spent += total(o.lines) + (o.delivery ?? 0)
  }
  return [...all.values()]
}

function Customers({ data, id }) {
  const [q, setQ] = useState('')
  const all = customersOf(data.orders)
  const c = all.find((x) => x.id === id)
  return (
    <Panes
      title="Customers" back="/admin/customers" id={id}
      side={<><p>Everyone who has ordered, with or without an account.</p><Find q={q} setQ={setQ} label="Name, phone, email or address" /></>}
      list={all.filter((x) => matches(q, x.name, x.phone, ...x.emails, ...x.places) || byPhone(q, x.phone)).map((x) => (
        <Row key={x.id} to={`/admin/customers/${x.id}`}><b>{x.name}</b><span>{many(x.orders.length, 'order')}</span><small>{x.phone}</small><small>{when(x.orders[0].date, false)}</small></Row>
      ))}
      empty={all.length ? 'No customers match.' : 'Customers appear here after their first order.'}
    >
      {c && <>
        <h2>{c.name}</h2>
        <p>{many(c.orders.length, 'order')}. {pkr(c.spent)} paid on delivered orders.</p>
        <Contact phone={c.phone} />
        {[...c.emails].map((email) => <Contact key={email} email={email} />)}
        <h3>{c.places.size > 1 ? 'Addresses' : 'Address'}</h3>
        {[...c.places].map((a) => <p key={a}>{a}</p>)}
        <h3>Orders</h3>
        <OrderRows orders={c.orders} />
      </>}
    </Panes>
  )
}

function Users({ data, id, act }) {
  const [q, setQ] = useState('')
  const user = data.users.find((u) => u.id === id)
  return (
    <Panes
      title="Users" back="/admin/users" id={id}
      side={<><p>People who created an account in the shop.</p><Find q={q} setQ={setQ} label="Name or email" /></>}
      list={data.users.filter((u) => matches(q, u.name, u.email)).map((u) => (
        <Row key={u.id} to={`/admin/users/${u.id}`}><b>{u.name}</b>{u.blocked ? <span className="adm-tag cancelled">Blocked</span> : <span>{many(data.orders.filter((o) => o.userId === u.id).length, 'order')}</span>}<small>{u.email}</small><small>{when(u.date, false)}</small></Row>
      ))}
      empty={data.users.length ? 'No users match.' : 'No one has created an account yet.'}
    >
      {user && <UserItem user={user} orders={data.orders.filter((o) => o.userId === id)} act={act} />}
    </Panes>
  )
}

function UserItem({ user: u, orders, act }) {
  const navigate = useNavigate()
  const [state, run] = useRun()
  const [link, setLink] = useState()
  return (
    <>
      <h2>{u.name}</h2>
      <p>Joined {when(u.date, false)}{u.blocked && '. Blocked: this person cannot log in.'}</p>
      <Contact email={u.email} />
      <h3>Orders</h3>
      {orders.length ? <OrderRows orders={orders} /> : <p>No orders with this account yet.</p>}
      <h3>Account</h3>
      <div className="adm-actions">
        {!u.blocked && <button disabled={state.busy} onClick={() => run(async () => setLink(`${location.origin}/reset#${(await act('user', { id: u.id, action: 'link' })).token}`))}>Make password reset link</button>}
        <button disabled={state.busy} onClick={() => run(async () => { setLink(); await act('user', { id: u.id, action: u.blocked ? 'unblock' : 'block' }) })}>{u.blocked ? 'Unblock' : 'Block'}</button>
        <Confirm label="Delete account" sure="Delete it for good? Their orders stay." busy={state.busy} onConfirm={() => run(async () => { await act('user', { id: u.id, action: 'delete' }); navigate('/admin/users', { replace: true }) })} />
      </div>
      <Problem state={state} />
      {link && !u.blocked && <label className="adm-link">Send this link only to {u.name}. It works once, for one hour.<input readOnly value={link} onFocus={(e) => e.target.select()} /></label>}
    </>
  )
}
