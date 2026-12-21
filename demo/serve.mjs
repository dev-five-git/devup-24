// Serves a built 체험판 the way GitHub Pages does, for a local look: node demo/serve.mjs <dir> [port]
// The query is ignored, /path finds /path/index.html or /path.html, anything else gets 404.html.
import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import { extname, join, normalize } from 'node:path'

const [dir, port = '4173'] = process.argv.slice(2)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain',
}
function find(path) {
  const base = join(dir, normalize(decodeURIComponent(path)))
  for (const file of [base, join(base, 'index.html'), base + '.html'])
    if (existsSync(file) && statSync(file).isFile()) return file
  return null
}
http
  .createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405)
      return res.end()
    }
    const file = find((req.url ?? '/').split('?')[0])
    const status = file ? 200 : 404
    const send = file ?? join(dir, '404.html')
    res.writeHead(status, {
      'content-type': types[extname(send)] ?? 'application/octet-stream',
    })
    createReadStream(send).pipe(res)
  })
  .listen(Number(port), () =>
    process.stdout.write('http://localhost:' + port + '\n'),
  )
