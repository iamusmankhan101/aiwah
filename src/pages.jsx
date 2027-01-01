import { useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { categories, products } from './products.js'
import { EMAIL, PHONE, PLATTER_CITY, due, feeText, hasPlatter, orderMessage, pkr, place, total, waLink } from './order.js'
import { OUTSIDE, deliveryFee, isArea, zones } from './delivery.js'
import { api, useStore } from './store.jsx'
import { Buy, Grid, Head, Icon, Love, Pill, Price } from './ui.jsx'
import glass from './img/black-glass.webp'
import handover from './img/handover.webp'
import hand from './img/hand-mid.webp'

const Page = ({ title, children }) => (
  <div className="wrap page"><title>{`${title} | Aiwah`}</title><h1>{title}</h1>{children}</div>
)
const Empty = ({ text }) => <div className="empty"><p>{text}</p><Pill to="/shop">Go to shop</Pill></div>

const sorts = {
  '': ['Featured', null],
  low: ['Price, low to high', (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || 0],
  high: ['Price, high to low', (a, b) => (b.price ?? -1) - (a.price ?? -1)],
}

function Search({ q, onSearch }) {
  const { hash, key } = useLocation()
  const focus = hash === '#search'
  return (
    <form id="search" className="search" role="search" onSubmit={(e) => { e.preventDefault(); onSearch(new FormData(e.currentTarget).get('q').trim()) }}>
      <Icon name="search" />
      <input key={focus ? key : q} autoFocus={focus} type="search" name="q" defaultValue={q} placeholder="Search couscous, lamb..." aria-label="Search products" />
    </form>
  )
}

export function Shop() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? '', cat = params.get('cat') ?? '', sort = params.get('sort') ?? ''
  const set = (key, value) => setParams((p) => { value ? p.set(key, value) : p.delete(key); return p }, { replace: true })
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const items = products.filter((p) => {
    const text = `${p.name} ${p.note} ${p.desc} ${categories[p.cat]}`.toLowerCase()
    return (!cat || p.cat === cat) && words.every((w) => text.includes(w))
  })
  const compare = sorts[sort]?.[1]
  if (compare) items.sort(compare)
  return (
    <Page title={q ? `Results for "${q}"` : categories[cat] ?? 'Shop'}>
      <div className="filters">
        <Search q={q} onSearch={(text) => set('q', text)} />
        <div className="tabs" role="group" aria-label="Category">
          {[['', 'All'], ...Object.entries(categories)].map(([id, label]) => (
            <button key={id} aria-pressed={cat === id} onClick={() => set('cat', id)}>{label}</button>
          ))}
        </div>
        <label>Sort <select value={sort} onChange={(e) => set('sort', e.target.value)}>
          {Object.entries(sorts).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
      </div>
      {items.length ? <Grid items={items} /> : <Empty text="Nothing matches that search. Try “couscous” or “lamb”." />}
    </Page>
  )
}

export function Product() {
  const { id } = useParams()
  const p = products.find((x) => x.id === id)
  return p ? <Detail key={id} product={p} /> : <NotFound />
}

function Detail({ product: p }) {
  const images = [p.image, ...p.photos]
  const [shown, setShown] = useState(0)
  return (
    <div className="wrap page">
      <title>{`${p.name} | Aiwah`}</title>
      <div className="detail">
        <div>
          <div className={`stage ${shown || p.full ? '' : 'cutout'}`} style={{ background: p.tone }}><img src={images[shown]} alt={p.name} /></div>
          <div className="thumbs">
            {images.map((src, i) => <button key={src} aria-pressed={i === shown} aria-label={`Photo ${i + 1}`} onClick={() => setShown(i)}><img src={src} alt="" /></button>)}
          </div>
        </div>
        <div className="info">
          <Link to={`/shop?cat=${p.cat}`}>{categories[p.cat]}</Link>
          <h1>{p.name}</h1>
          <p className="note">{p.note}</p>
          <Price product={p} />
          <p>{p.desc}</p>
          {p.cat === 'platters' && <p className="lahore">Delivered in Lahore only</p>}
          <div className="row"><Buy product={p} /><Love product={p} /></div>
          {p.price != null && <Pill to="/cart">View cart</Pill>}
        </div>
      </div>
      <section className="block"><Head title="More from aiwah" to="/shop" /><Grid items={products.filter((x) => x.id !== p.id)} /></section>
    </div>
  )
}

export function Loved() {
  const { loved } = useStore()
  const items = products.filter((p) => loved.includes(p.id))
  return <Page title="Loved">{items.length ? <Grid items={items} /> : <Empty text="Tap the heart on a product to keep it here." />}</Page>
}

const rates = 'Delivery is free in Askari 11 and PKR 200 to PKR 400 across Lahore, depending on your area.'

const Summary = ({ lines, area, children }) => (
  <aside className="summary">
    <h2>Your order</h2>
    {lines.map((l) => <p key={l.id} className="item"><img src={products.find((p) => p.id === l.id).image} alt="" /><span>{l.qty} x {l.name}</span><span>{pkr(l.price * l.qty)}</span></p>)}
    <p className="sum"><b>Subtotal</b><b>{pkr(total(lines))}</b></p>
    {hasPlatter(lines, products) && <small><b>Cooked platters are delivered in Lahore only.</b></small>}
    {area && <p><span>Delivery</span><span>{feeText(deliveryFee(area))}</span></p>}
    {area && <p className="sum"><b>Cash to pay</b><b>{due({ lines, delivery: deliveryFee(area) })}</b></p>}
    {!area && <small>{rates}</small>}
    {area && deliveryFee(area) == null && <small>We confirm the delivery charge with you before sending your order.</small>}
    {children}
  </aside>
)

export function Cart() {
  const { lines, setQty } = useStore()
  if (!lines.length) return <Page title="Cart"><Empty text="Your cart is empty." /></Page>
  return (
    <Page title="Cart">
      <div className="split">
        <ul className="lines">
          {lines.map((l) => {
            const p = products.find((x) => x.id === l.id)
            return (
              <li key={l.id}>
                <img src={p.image} alt="" />
                <div><Link to={`/product/${l.id}`}>{l.name}</Link><small>{pkr(l.price)} {p.unit}</small></div>
                <Buy product={p} />
                <b>{pkr(l.price * l.qty)}</b>
                <button className="link" onClick={() => setQty(l.id, 0)} aria-label={`Remove ${l.name}`}>Remove</button>
              </li>
            )
          })}
        </ul>
        <Summary lines={lines}><Pill to="/checkout">Checkout</Pill></Summary>
      </div>
    </Page>
  )
}

const phone = { type: 'tel', pattern: '\\+?[0-9 \\-]{10,16}', title: 'A phone number, for example 0300 1234567' }

const Field = ({ label, optional, hint, last, ...input }) => (
  <label>
    <span>{label} {optional && <small>(optional)</small>}</span>
    <input pattern={input.required ? '.*\\S.*' : undefined} defaultValue={last[input.name]} {...input} />
    {hint && <small>{hint}</small>}
  </label>
)

export function Checkout() {
  // Wait for the account, so its saved details can fill the form.
  return useStore().account === undefined ? <Page title="Checkout"><p role="status">Loading...</p></Page> : <CheckoutForm />
}

function CheckoutForm() {
  const { lines, orders, account, placeOrder } = useStore()
  const last = orders[0] ?? account ?? {} // returning customers find their details filled in
  const navigate = useNavigate()
  const [state, setState] = useState({})
  const [area, setArea] = useState(isArea(last.area) ? last.area : '')
  // Same key on every retry, so a double tap or a lost reply never creates two orders.
  const [key] = useState(() => crypto.getRandomValues(new Uint32Array(4)).join('-'))
  if (!lines.length && !state.done) return <Navigate to="/cart" replace />

  async function submit(e) {
    e.preventDefault()
    if (state.busy) return
    const form = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]))
    if (hasPlatter(lines, products) && form.area === OUTSIDE) return setState({ error: PLATTER_CITY, cart: true })
    setState({ busy: true })
    try {
      const data = await api('/api/orders', { ...form, key, items: Object.fromEntries(lines.map((l) => [l.id, l.qty])), total: total(lines), delivery: deliveryFee(form.area) })
      setState({ done: true })
      placeOrder({ ...form, city: form.city ?? 'Lahore', status: 'new', ...data, lines })
      navigate(`/thank-you/${data.id}`, { replace: true })
    } catch (e) {
      setState({ error: e.message })
    }
  }
  return (
    <Page title="Checkout">
      <form className="split" onSubmit={submit}>
        <div>
          <fieldset className="fields">
            <legend>Contact</legend>
            {!account && <p className="wide">Have an account? <Link className="link" to="/login" state={{ from: '/checkout' }}>Log in</Link> or continue as a guest.</p>}
            <Field label="Full name" name="name" last={last} required maxLength="80" autoComplete="name" />
            <Field label="Phone" name="phone" last={last} required {...phone} autoComplete="tel" />
            <Field label="Second phone or WhatsApp" optional name="phone2" last={last} {...phone} />
            <Field label="Email" optional name="email" last={last} type="email" maxLength="120" autoComplete="email" hint="We send your order confirmation here." />
          </fieldset>
          <fieldset className="fields">
            <legend>Delivery address</legend>
            <label className={area === OUTSIDE ? '' : 'wide'}>Area<select name="area" required value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="" disabled>Choose your area</option>
              {zones.map((z) => (
                <optgroup key={z.fee} label={z.fee == null ? 'Charge confirmed with you' : `Delivery ${feeText(z.fee)}`}>
                  {z.areas.map((a) => <option key={a}>{a}</option>)}
                </optgroup>
              ))}
            </select></label>
            {area === OUTSIDE && <Field label="City" name="city" last={last} required maxLength="60" autoComplete="address-level2" />}
            <Field label="House or flat number" name="house" last={last} required maxLength="60" autoComplete="address-line1" />
            <Field label="Street, block or sector" name="street" last={last} required maxLength="120" autoComplete="address-line2" />
            <Field label="Nearest landmark" optional name="landmark" last={last} maxLength="100" />
            {area === OUTSIDE && <Field label="Postal code" optional name="postcode" last={last} maxLength="10" autoComplete="postal-code" />}
            <label className="wide"><span>Delivery notes <small>(optional)</small></span><textarea name="notes" rows="3" maxLength="300" /></label>
          </fieldset>
          <fieldset className="fields">
            <legend>Payment</legend>
            <label className="cod wide"><input type="radio" name="payment" value="cod" defaultChecked /><span><b>Cash on delivery</b><br />Pay in cash when your order arrives. Nothing to pay now.</span></label>
          </fieldset>
        </div>
        <Summary lines={lines} area={area}>
          <button className="pill" type="submit" disabled={state.busy}>{state.busy ? 'Placing order...' : 'Place order'}</button>
          {state.error && <p className="error" role="alert">{state.error}</p>}
          <Link className="link" to="/cart">Edit cart</Link>
          {state.error && !state.cart && <a className="link" href={waLink('Hello Aiwah! I had trouble ordering on the website.')} target="_blank" rel="noreferrer">Get help on WhatsApp</a>}
        </Summary>
      </form>
    </Page>
  )
}

const statusText = { new: 'Received', confirmed: 'Confirmed', delivered: 'Delivered', cancelled: 'Cancelled' }

export function ThankYou() {
  const { id } = useParams()
  const { account, orders } = useStore()
  const [copied, setCopied] = useState(false)
  const o = orders.find((x) => x.id === id)
  if (!o) return account === undefined
    ? <Page title="Your order"><p role="status">Loading...</p></Page>
    : <Page title="Your order"><div className="empty"><p>We cannot show this order here. If you ordered with an account, log in to see it.</p><Pill to="/login">Log in</Pill></div></Page>
  return (
    <div className="wrap page thanks">
      <title>Thank you | Aiwah</title>
      <div className="thanks-top">
        <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" /><path d="m14 25 7 7 14-16" /></svg>
        <h1>Thank you, {o.name.split(' ')[0]}!</h1>
        <p>We have received your order.</p>
        <div className="number">
          <span>Order number</span><b>{o.id}</b>
          <button onClick={() => navigator.clipboard.writeText(o.id).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
        {o.emailed && <p>A confirmation is on its way to {o.email}.</p>}
      </div>
      <div className="split">
        <div>
          <h2>What happens next</h2>
          <ol className="steps">
            <li><b>We contact you</b> on {o.phone} to confirm your order and delivery.</li>
            <li><b>We deliver</b> to {place(o)}.</li>
            <li><b>You pay in cash</b> when it arrives: {due(o)}.</li>
          </ol>
          <div className="row">
            <Pill to="/shop">Continue shopping</Pill>
            <a className="link" href={waLink(`Hello Aiwah! I have a question about order ${o.id}.`)} target="_blank" rel="noreferrer">Ask about this order</a>
          </div>
          {!account && <p className="offer">Want to follow your next orders from any device? <Link className="link" to="/signup">Create an account</Link></p>}
        </div>
        <aside className="summary">
          <h2>Your order</h2>
          {o.lines.map((l) => <p key={l.id}><span>{l.qty} x {l.name}</span><span>{pkr(l.price * l.qty)}</span></p>)}
          <p><span>Delivery</span><span>{feeText(o.delivery)}</span></p>
          <p className="sum"><b>Cash to pay</b><b>{due(o)}</b></p>
        </aside>
      </div>
    </div>
  )
}

export function Orders() {
  const { orders, account, setAccount } = useStore()
  const [error, setError] = useState()
  if (account === undefined) return <Page title="My orders"><p role="status">Loading...</p></Page>
  return (
    <Page title={account ? 'My account' : 'My orders'}>
      {account
        ? <div className="who"><p><b>{account.name}</b><br />{account.email}</p><button className="link" onClick={() => api('/api/logout', {}).then(() => setAccount(null), (e) => setError(e.message))}>Log out</button></div>
        : <p className="lead"><Link className="link" to="/login">Log in</Link> or <Link className="link" to="/signup">create an account</Link> to follow your orders from any device.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {orders.length ? <>
        <ul className="orders">
          {orders.map((o) => (
            <li key={o.id}>
              <div><h2>{o.id}</h2><small>{new Date(o.date).toLocaleString()}</small></div>
              <p>{account && <span className="status">{statusText[o.status]}</span>} {o.lines.map((l) => `${l.qty} x ${l.name}`).join(', ')}</p>
              <b>{due(o)} <small>{o.delivery != null && `including ${feeText(o.delivery).replace('Free', 'free')} delivery, `}{o.payment ?? 'before delivery'}</small></b>
              <div className="row"><Pill href={waLink(orderMessage(o))}>Ask about this order</Pill></div>
            </li>
          ))}
        </ul>
        {!account && <small>Guest orders are saved in this browser only.</small>}
      </> : <Empty text={account ? 'No orders yet. Orders you place while logged in appear here.' : 'No orders from this browser yet.'} />}
    </Page>
  )
}

// The sky and hand from the home page beside every account form.
const AccountPage = ({ title, heading = title, tabs, children }) => (
  <div className="wrap page">
    <title>{`${title} | Aiwah`}</title>
    <div className="access">
      <div className="access-art" aria-hidden="true"><p>Say aiwah. <span>Taste Tripoli.</span></p><img src={hand} alt="" /></div>
      <div className="access-form">{tabs}<h1>{heading}</h1>{children}</div>
    </div>
  </div>
)
const AccountTabs = () => {
  const { state } = useLocation()
  return <div className="access-tabs"><NavLink to="/login" state={state} replace>Log in</NavLink><NavLink to="/signup" state={state} replace>Sign up</NavLink></div>
}

function PasswordField({ hint, ...input }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="password">
      <label htmlFor="password">Password</label>
      <div>
        <input id="password" name="password" type={shown ? 'text' : 'password'} required maxLength="128" autoCapitalize="none" spellCheck="false" aria-describedby={hint && 'password-hint'} {...input} />
        <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
      </div>
      {hint && <small id="password-hint">{hint}</small>}
    </div>
  )
}

// One form for login, signup, forgotten and new password.
function AccountForm({ title, heading, tabs, action, button, fields, intro, extra, children, onDone }) {
  const { setAccount } = useStore()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [status, setStatus] = useState({})
  async function submit(e) {
    e.preventDefault()
    if (status.busy) return
    setStatus({ busy: true })
    try {
      const data = await api(action, { ...Object.fromEntries(new FormData(e.currentTarget)), ...extra })
      if (onDone) return onDone()
      setAccount(data.account)
      navigate(state?.from ?? '/orders', { replace: true })
    } catch (err) { setStatus({ error: err.message }) }
  }
  return (
    <AccountPage title={title} heading={heading} tabs={tabs}>
      <form className="account" onSubmit={submit}>
        {state?.from === '/checkout' ? <p>Your cart is saved. We take you straight back to checkout.</p> : intro && <p>{intro}</p>}
        {fields.includes('name') && <Field label="Full name" name="name" last={{}} required maxLength="80" autoComplete="name" />}
        {fields.includes('email') && <Field label="Email" name="email" type="email" last={{}} required maxLength="120" autoComplete="email" />}
        {fields.includes('password') && <PasswordField autoComplete="current-password" />}
        {fields.includes('new') && <PasswordField minLength="8" autoComplete="new-password" hint="At least 8 characters." />}
        {status.error && <p className="error" role="alert">{status.error}</p>}
        <button className="pill" disabled={status.busy}>{status.busy ? 'Please wait...' : button}</button>
        {children}
        {state?.from === '/checkout' && <p><Link className="link" to="/checkout">Continue as a guest</Link></p>}
      </form>
    </AccountPage>
  )
}

export function Login() {
  return (
    <AccountForm key="login" title="Log in" heading="Welcome back" tabs={<AccountTabs />} intro="See your orders and check out faster." action="/api/login" button="Log in" fields={['email', 'password']}>
      <p><Link className="link" to="/forgot">Forgot your password?</Link></p>
    </AccountForm>
  )
}

export function Signup() {
  return (
    <AccountForm key="signup" title="Create an account" tabs={<AccountTabs />} action="/api/signup" button="Create account" fields={['name', 'email', 'new']} intro="Follow your orders from any device and check out faster." />
  )
}

export function Forgot() {
  const [sent, setSent] = useState(false)
  if (sent) return <AccountPage title="Check your email"><p role="status">If there is an account with that email, we have sent a link to choose a new password. It works for one hour.</p><p><Link className="link" to="/login">Back to log in</Link></p></AccountPage>
  return (
    <AccountForm title="Forgot password" intro="Enter your email and we will send you a link to choose a new one." action="/api/forgot" button="Email me a link" fields={['email']} onDone={() => setSent(true)}>
      <p><Link className="link" to="/login">Back to log in</Link></p>
    </AccountForm>
  )
}

export function Reset() {
  // The token sits after #, so it never appears in server logs.
  const [token] = useState(() => window.location.hash.slice(1))
  return <AccountForm title="Choose a new password" action="/api/reset" button="Save password" fields={['new']} extra={{ token }} />
}

export const Story = () => (
  <Page title="Our story">
    <div className="article">
      <img src={glass} alt="Couscous in a hand-painted clay bowl beside an Aiwah pack" />
      <div>
        <p className="lead">Our family spent a decade on Libya's Mediterranean coast. We brought the cooking home to Lahore.</p>
        <p>Whether you serve our light, steam-cooked couscous at home or order a slow-cooked lamb platter, every bite shares a cherished family tradition.</p>
        <h2>What is couscous?</h2>
        <p>A traditional North African food made from durum wheat semolina and olive oil. Serve it with vegetables, meat or sauces, or in place of rice.</p>
        <h2>A thousand years of rolling</h2>
        <p>Couscous comes from the Maghreb and its indigenous Amazigh people. Written recipes first appear in North African cookbooks during the Zirid dynasty (972-1148). The name comes from the Berber <i>seksu</i>, meaning “well rolled”.</p>
        <Pill to="/shop">Taste it</Pill>
      </div>
    </div>
  </Page>
)

const faqs = [
  ['How do I order?', 'Add items to your cart, check out and place your order. We will contact you to confirm delivery.'],
  ['Where do you deliver?', 'Our couscous packs are available across Pakistan, including Lahore, Islamabad and Karachi. Cooked platters are delivered in Lahore only. We contact you to confirm delivery to your address.'],
  ['How much is delivery?', `${rates} You see the exact charge at checkout. For other cities, or a Lahore area that is not listed, we confirm it with you before sending your order.`],
  ['How do I pay?', 'Cash on delivery. You pay when your order arrives; nothing is charged on this site.'],
  ['What does half steamed mean?', 'The couscous has already been partly steamed, so it needs less cooking at home.'],
  ['What is it made from?', 'Durum wheat semolina and olive oil. It contains wheat, so it is not gluten free.'],
  ['How many does a platter serve?', 'Each lamb or chicken platter serves 1-2 people.'],
]
export const Help = () => (
  <Page title="Help">
    <div className="article">
      <img src={handover} alt="An Aiwah couscous pouch handed over outside the shop" />
      <div>
        <p className="lead">Talk to us in Lahore.</p>
        <p><a href={`tel:+${PHONE}`}>+92 317 4050432</a><br /><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        <Pill href={waLink('Hello Aiwah! I have a question.')}>WhatsApp us</Pill>
        <h2 id="faq">FAQs</h2>
        {faqs.map(([q, a]) => <details key={q} name="faq"><summary>{q}</summary><p>{a}</p></details>)}
      </div>
    </div>
  </Page>
)

export const NotFound = () => <Page title="Page not found"><Empty text="That page does not exist." /></Page>
