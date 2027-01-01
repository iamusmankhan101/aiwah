import { products } from './products.js'
import { Carousel, Head, Marquee, Pill } from './ui.jsx'
import pack from './img/cut-black-500.webp'
import couscous from './img/cut-couscous-bowl.webp'
import olivePack from './img/cut-olive-500.webp'
import handLeft from './img/hand-left.webp'
import handMid from './img/hand-mid.webp'
import handRight from './img/hand-right.webp'
import olive from './img/olive-1kg.webp'

// Claims printed on the pack or made on aiwahfoods.com. No third-party certifications.
const facts = [
  ['Handcrafted', 'M14 26v-9a2.5 2.5 0 0 1 5 0v6-9a2.5 2.5 0 0 1 5 0v9-8a2.5 2.5 0 0 1 5 0v11c0 6-3 9-8 9-4 0-6-2-8-5l-3-5c-1-2 2-4 4-1Z'],
  ['Made with olive oil', 'M24 11c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16Zm-3.5 17a4 4 0 0 0 3.5 3.5'],
  ['Durum wheat semolina', 'M24 37V14m0 6c-5 0-6-3-6-6 4 0 6 2 6 6Zm0 0c5 0 6-3 6-6-4 0-6 2-6 6Zm0 8c-5 0-7-3-7-6 5 0 7 2 7 6Zm0 0c5 0 7-3 7-6-5 0-7 2-7 6Z'],
  ['100% natural', 'M14 33c0-12 6-18 20-18 0 13-6 19-16 17m-5 4c3-7 7-11 13-14'],
  ['Source of protein', 'M13 25h22c0 6-5 10-11 10s-11-4-11-10Zm3-4c1-5 4-7 8-7s7 2 8 7'],
  ['Half steamed', 'M14 29h20l-2 7H16l-2-7Zm4-4c-2-3 2-5 0-9m6 9c-2-3 2-5 0-9m6 9c-2-3 2-5 0-9'],
]
const reasons = [
  [couscous, 'Rolled the Libyan way', 'Quality durum semolina and olive oil, prepared by authentic Libyan methods to keep the real taste and texture.'],
  [pack, 'Half steamed for you', 'Serve it with vegetables, meat or sauce, or wherever you would normally reach for rice.'],
  [olivePack, 'Brought to your door', 'Packs are available across Pakistan. Order online and pay in cash when they arrive.'],
]

export function Home() {
  const olives = products.filter((p) => p.id.startsWith('olive'))
  return (
    <>
      <title>Aiwah | A taste of Tripoli</title>
      <section className="hero">
        <div className="hero-copy">
          <h1>Say aiwah. <span>Taste Tripoli.</span></h1>
          <p>Libyan couscous, handcrafted in Lahore.</p>
          <Pill to="/shop">order now</Pill>
        </div>
        <div className="packs" role="img" aria-label="Three hands holding up Aiwah couscous: two black packs and an olive pouch">
          <img src={handLeft} alt="" /><img src={handRight} alt="" /><img src={handMid} alt="" />
        </div>
      </section>

      <section className="whyband">
        <h2>Why aiwah?</h2>
        <ul className="facts wrap">
          {facts.map(([label, d]) => (
            <li key={label}><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" /><path d={d} /></svg>{label}</li>
          ))}
        </ul>
      </section>

      <section className="wrap block"><div className="panel">
        <Head title="Find your couscous" to="/shop" />
        <Carousel items={products} label="Products" />
      </div></section>

      <Marquee className="shout" items={['Rooted in Libya, made in Lahore,']} />

      <section className="wrap block">
        <div className="reasons">
          {reasons.map(([img, title, text]) => <div key={title} className="reveal"><img src={img} alt="" loading="lazy" /><h2>{title}</h2><p>{text}</p></div>)}
        </div>
        <div className="center"><Pill to="/story">more about aiwah</Pill></div>
      </section>

      {olives.length > 0 && <section className="wrap block spot">
        <div className="photo reveal"><img src={olive} alt="Aiwah 1 kg olive pouch with olive oil, olives and a bowl of couscous" loading="lazy" /><span className="drop">1 kg</span></div>
        <div>
          <h2>Meet the olive pouch</h2>
          <p className="say">The same taste of Tripoli in two sizes: 500 g, or a full kilo for a bigger table.</p>
          <Carousel items={olives} label="Olive pouches" />
        </div>
      </section>}

      <section className="wrap block">
        <div className="rice reveal">
          <div><h2>A hearty feast, without the heaviness</h2><p>Gram for gram, compared with white rice.</p></div>
          <dl>
            <div><dt>fewer calories</dt><dd>14%</dd></div>
            <div><dt>more protein</dt><dd>50%</dd></div>
            <div><dt>more fibre</dt><dd>3x</dd></div>
          </dl>
        </div>
      </section>
    </>
  )
}
