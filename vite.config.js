import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { handler } from './server.js'

export default defineConfig({
  plugins: [react(), { name: 'orders-api', configureServer: (s) => void s.middlewares.use(handler) }],
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**'] } },
})
