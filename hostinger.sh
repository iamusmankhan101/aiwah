#!/bin/sh
# Makes aiwah-hostinger.zip: the finished pages plus the server, laid out like Hostinger's own
# Express example (server.js starts it, no build script). Anything else and it publishes only the pages, or fails.
set -e
cd "$(dirname "$0")"
npm run build
out=$(mktemp -d)
mkdir "$out/src"
cp -R dist "$out/pages"
cp storage.js "$out/"
cp server.js "$out/shop.js"
sed "s|./server.js|./shop.js|" start.js > "$out/server.js"
echo "import './server.js'" > "$out/start.js" # in case the entry file is still set to start.js
cp src/catalog.js src/delivery.js src/order.js "$out/src/"
node -e '
  const p = require("./package.json"), need = ["express", "mysql2", "nodemailer", "pg", "@vercel/functions"]
  const dependencies = Object.fromEntries(need.map((n) => [n, p.dependencies[n]]))
  const scripts = { start: "node server.js" }
  console.log(JSON.stringify({ name: p.name, private: true, version: p.version, type: p.type, main: "server.js", engines: p.engines, scripts, dependencies }, null, 2))
' > "$out/package.json"
(cd "$out" && npm install --package-lock-only --silent)
rm -f aiwah-hostinger.zip
(cd "$out" && zip -qr - .) > aiwah-hostinger.zip
rm -r "$out"
echo "Ready: aiwah-hostinger.zip"
