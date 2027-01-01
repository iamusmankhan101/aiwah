// Starts the site on a normal Node.js host (Hostinger, Render, your computer). Vercel uses api/index.js instead.
// The shop needs no framework; Express is here because Hostinger runs a server only when it recognises one.
import express from 'express'
import { app } from './server.js'

const port = process.env.PORT || 3000
express().disable('x-powered-by').use(app).listen(port, () => console.log(`Aiwah is running on http://localhost:${port}`))
