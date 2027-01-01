import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/host-grotesk'
import '@fontsource/bebas-neue'
import '@fontsource/gasoek-one'
import './style.css'
import { StoreProvider } from './store.jsx'
import App from './App.jsx'
import { loadProducts } from './products.js'

await loadProducts()

createRoot(document.getElementById('root')).render(
  <BrowserRouter><StoreProvider><App /></StoreProvider></BrowserRouter>,
)
