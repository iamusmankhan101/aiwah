// The starting products. Once a product is saved in /admin, the saved version is used instead of this one.
export const categories = { packs: 'Couscous packs' }

const craft =
  'Handcrafted from quality durum semolina and prepared with olive oil, following authentic Libyan methods. Made to preserve the genuine taste and texture of traditional Libyan couscous.'

// price is in PKR; null shows "Ask for price" (WhatsApp). images are files in src/img, main one first.
export const catalog = [
  { id: 'couscous-500g', size: '500 g', tone: '#ee8a2c', name: 'Couscous 500 g', note: 'Half steamed', unit: 'per pack', price: 800, cat: 'packs', desc: craft, images: ['black-bowl', 'gold-black', 'black-stone', 'black-wood', 'black-glass'] },
  { id: 'olive-pouch-500g', size: '500 g', tone: '#f6dfa9', name: 'Olive Pouch 500 g', note: 'A taste of Tripoli', unit: 'per pack', price: 800, cat: 'packs', desc: craft, images: ['olive-500'] },
  { id: 'olive-pouch-1kg', size: '1 kg', tone: '#bdd08f', name: 'Olive Pouch 1 kg', note: 'A taste of Tripoli', unit: 'per pack', price: 1600, cat: 'packs', desc: craft, images: ['olive-1kg', 'handover'] },
]
