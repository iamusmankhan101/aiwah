import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from './store.jsx'
import { MAX_QTY, pkr, waLink } from './order.js'

const paths = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.5 4.5',
  heart: 'M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11Z',
  bag: 'M5 8h14l-1 12H6L5 8Zm4 0V7a3 3 0 0 1 6 0v1',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 20c.5-3.5 3.5-5 7-5s6.5 1.5 7 5',
  chat: 'M4 5h16v11H10l-4 4v-4H4V5Z',
  arrow: 'm9 5 7 7-7 7',
  back: 'm15 5-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  box: 'm4 8 8-4 8 4v8.5L12 21l-8-4.5V8Zm0 0 8 4 8-4m-8 4v9',
  users: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM2.5 20c.4-3.3 3-5 6.5-5s6.1 1.7 6.5 5M16 5.3a3.5 3.5 0 0 1 0 6.4m2 3.6c2 .7 3.2 2.3 3.5 4.7',
}
export const Icon = ({ name }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
)

export const Pill = ({ to, href, children }) =>
  href ? <a className="pill" href={href} target="_blank" rel="noreferrer">{children}</a> : <Link className="pill" to={to}>{children}</Link>

export const Head = ({ title, to }) => (
  <div className="head"><h2>{title}</h2>{to && <Link className="viewall" to={to}>view all <i><Icon name="arrow" /></i></Link>}</div>
)

// Two identical halves slide by 50% for a seamless loop; only the first is read aloud.
export const Marquee = ({ items, className }) => (
  <div className={`marquee ${className}`}>
    {[0, 1].map((half) => (
      <div key={half} aria-hidden={half === 1}>
        {[0, 1, 2].map((n) => items.map((t) => <span key={t + n} aria-hidden={n > 0}>{t}</span>))}
      </div>
    ))}
  </div>
)

export function Buy({ product: p }) {
  const { qtyOf, setQty } = useStore()
  const qty = qtyOf(p.id)
  if (p.state === 'soldout') return <button className="add" disabled>Sold out</button>
  if (p.price == null)
    return <a className="add" href={waLink(`Hello Aiwah! What is the price of ${p.name}?`)} target="_blank" rel="noreferrer"><Icon name="chat" /> Ask for price</a>
  if (!qty) return <button className="add" onClick={() => setQty(p.id, 1)} aria-label={`Add ${p.name} to cart`}><Icon name="plus" /> Add to cart</button>
  return (
    <div className="qty" role="group" aria-label={`Quantity of ${p.name}`}>
      <button onClick={() => setQty(p.id, qty - 1)} aria-label="Remove one"><Icon name="minus" /></button>
      <output>{qty}</output>
      <button onClick={() => setQty(p.id, qty + 1)} disabled={qty >= MAX_QTY} aria-label="Add one"><Icon name="plus" /></button>
    </div>
  )
}

export function Love({ product: p }) {
  const { loved, toggleLoved } = useStore()
  return <button className="love" aria-pressed={loved.includes(p.id)} aria-label={`Love ${p.name}`} onClick={() => toggleLoved(p.id)}><Icon name="heart" /></button>
}

export const Price = ({ product: p }) =>
  p.price == null ? <p className="price"><small>Price on request</small></p> : <p className="price">{pkr(p.price)} <small>{p.unit}</small></p>

const Card = ({ product: p }) => (
  <li className="card">
    <Love product={p} />
    <Link to={`/product/${p.id}`}>
      <div className={`swatch ${p.full ? 'full' : ''}`} style={{ background: p.tone }}><span className="tag">{p.size}</span><img src={p.image} alt="" loading="lazy" /></div>
      <h3>{p.name}</h3>
    </Link>
    <div className="meta"><span className="note">{p.note}</span><Price product={p} /></div>
    <Buy product={p} />
  </li>
)

export const Grid = ({ items }) => <ul className="grid">{items.map((p) => <Card key={p.id} product={p} />)}</ul>

export function Carousel({ items, label }) {
  const track = useRef(null)
  const [pos, setPos] = useState({ start: 0, size: 1 })
  const measure = () => {
    const t = track.current
    if (t) setPos({ start: t.scrollLeft / t.scrollWidth, size: t.clientWidth / t.scrollWidth })
  }
  useEffect(() => {
    const ro = new ResizeObserver(measure)
    ro.observe(track.current)
    return () => ro.disconnect()
  }, [])
  const move = (dir) => track.current.scrollBy({ left: dir * (track.current.firstElementChild.offsetWidth + 16), behavior: 'smooth' })
  return (
    <div className="carousel">
      <ul ref={track} onScroll={measure} aria-label={label}>{items.map((p) => <Card key={p.id} product={p} />)}</ul>
      {pos.size < 0.99 && <div className="controls">
        <div className="bar"><i style={{ left: `${pos.start * 100}%`, width: `${pos.size * 100}%` }} /></div>
        <button onClick={() => move(-1)} disabled={pos.start < 0.01} aria-label="Previous products"><Icon name="back" /></button>
        <button onClick={() => move(1)} disabled={pos.start + pos.size > 0.99} aria-label="Next products"><Icon name="arrow" /></button>
      </div>}
    </div>
  )
}
