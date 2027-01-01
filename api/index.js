// Vercel runs this for /api and /uploads (see vercel.json). Pages and images come from the built site.
import { handler } from '../server.js'

export default (req, res) => handler(req, res, () => { res.statusCode = 404; res.end('Not found') })
