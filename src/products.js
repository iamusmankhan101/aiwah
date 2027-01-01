import { catalog, categories } from './catalog.js'

export { categories }

const files = import.meta.glob('./img/*.webp', { eager: true, import: 'default' })
/** Address of a product photo: an upload ("/uploads/...") or the name of a file in src/img. */
export const imageUrl = (name) => (name.startsWith('/') ? name : files[`./img/${name}.webp`])

const view = ({ images, ...p }) => {
  const [image, ...photos] = images.map(imageUrl)
  return { ...p, image, photos, full: !/^cut-|\.webp$/.test(images[0]) } // only "cut-" files and .webp uploads have a cut-out background; other photos fill their frame
}
export let products = catalog.map(view)

/** Get the current products before the first render. Offline, the built-in ones stay; the server still checks every price. */
export async function loadProducts() {
  try {
    const data = await (await fetch('/api/products', { signal: AbortSignal.timeout(8000) })).json()
    products = data.products.map(view)
  } catch {}
}
