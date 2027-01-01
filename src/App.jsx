import { Suspense, lazy, useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useStore } from './store.jsx'
import { EMAIL, PHONE, waLink } from './order.js'
import { Icon, Marquee } from './ui.jsx'
import { Home } from './Home.jsx'
import { Cart, Checkout, Forgot, Help, Login, Loved, NotFound, Orders, Product, Reset, Shop, Signup, Story, ThankYou } from './pages.jsx'

const Admin = lazy(() => import('./Admin.jsx')) // customers never download it

const news = ['Libyan couscous, handcrafted in Lahore', 'Cash on delivery', 'Packs available across Pakistan']

function Header() {
  const { count, loved, account } = useStore()
  return (
    <>
      <Marquee className="news" items={news} />
      <header className="wrap top">
        <nav aria-label="Main">
          <NavLink to="/shop">shop</NavLink>
          <Link to="/shop?cat=platters">platters</Link>
          <NavLink to="/story">our story</NavLink>
          <NavLink to="/help">help</NavLink>
        </nav>
        <Link to="/" className="logo" aria-label="Aiwah, home" />
        <div className="actions">
          <Link to={account ? '/orders' : '/login'} className="orders-link">{account ? 'my account' : 'log in'}</Link>
          <Link to="/shop#search" aria-label="Search"><Icon name="search" /></Link>
          <Link to="/loved" aria-label={`Loved, ${loved.length} items`}><Icon name="heart" /></Link>
          <Link to="/cart" aria-label={`Cart, ${count} items`}><Icon name="bag" /><b className="badge">{count}</b></Link>
        </div>
      </header>
    </>
  )
}

function Footer() {
  return (
    <footer>
      <div className="wrap cols">
        <div>
          <div className="logo" role="img" aria-label="Aiwah" />
          <p>Handcrafted Libyan couscous, made in Lahore and inspired by our family's decade in Libya.</p>
        </div>
        <div><h2>Shop</h2><Link to="/shop?cat=packs">Couscous packs</Link><Link to="/shop?cat=platters">Cooked platters</Link><Link to="/loved">Loved</Link></div>
        <div><h2>Aiwah</h2><Link to="/story">Our story</Link><Link to="/help#faq">FAQs</Link><Link to="/orders">My orders</Link></div>
        <div>
          <h2>Contact</h2>
          <span>Lahore, Pakistan</span>
          <a href={`tel:+${PHONE}`}>+92 317 4050432</a>
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          <a href={waLink('Hello Aiwah!')} target="_blank" rel="noreferrer">WhatsApp</a>
          <a href="https://www.instagram.com/aiwah.pk" target="_blank" rel="noreferrer">Instagram</a>
        </div>
      </div>
      <div className="wrap legal">© {new Date().getFullYear()} Aiwah. All rights reserved.</div>
    </footer>
  )
}

export default function App() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash && pathname !== '/reset') document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  if (/^\/admin(\/|$)/.test(pathname)) return <Suspense fallback={null}><Routes><Route path="/admin/:section?/:id?" element={<Admin />} /><Route path="*" element={<NotFound />} /></Routes></Suspense>
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/loved" element={<Loved />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/thank-you/:id" element={<ThankYou />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot" element={<Forgot />} />
          <Route path="/reset" element={<Reset />} />
          <Route path="/story" element={<Story />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
