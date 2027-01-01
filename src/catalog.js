// The starting products. Once a product is saved in /admin, the saved version is used instead of this one.
export const categories = { packs: 'Couscous packs', platters: 'Cooked platters' }

const craft =
  'Handcrafted from quality durum semolina and prepared with olive oil, following authentic Libyan methods. Made to preserve the genuine taste and texture of traditional Libyan couscous.'
const platter = 'Light, aromatic couscous paired with juicy, slow, steam-cooked tender meat that falls right off the bone.'

// price is in PKR; null shows "Ask for price" (WhatsApp). images are files in src/img, main one first.
export const catalog = [
  { id: 'couscous-500g', size: '500 g', tone: '#ee8a2c', name: 'Couscous 500 g', note: 'Half steamed', unit: 'per pack', price: 800, cat: 'packs', desc: craft, images: ['cut-black-500', 'black-stone', 'black-bowl', 'black-wood', 'black-glass', 'gold-black'] },
  { id: 'platter-lamb', size: 'Serves 1-2', tone: '#7d1f2a', name: 'Libyan Couscous with Lamb', note: 'Traditional', unit: 'per platter', price: 1800, cat: 'platters', desc: platter, images: ['cut-dish', 'dish'] },
  { id: 'platter-chicken', size: 'Serves 1-2', tone: '#1f7265', name: 'Libyan Couscous with Chicken', note: 'Slow-cooked', unit: 'per platter', price: 1200, cat: 'platters', desc: platter, images: ['cut-dish', 'dish'] },
  { id: 'olive-pouch-500g', size: '500 g', tone: '#f6dfa9', name: 'Olive Pouch 500 g', note: 'A taste of Tripoli', unit: 'per pack', price: 800, cat: 'packs', desc: craft, images: ['cut-olive-500', 'olive-500'] },
  { id: 'olive-pouch-1kg', size: '1 kg', tone: '#bdd08f', name: 'Olive Pouch 1 kg', note: 'A taste of Tripoli', unit: 'per pack', price: 1600, cat: 'packs', desc: craft, images: ['cut-olive-1kg', 'olive-1kg', 'handover'] },
]
