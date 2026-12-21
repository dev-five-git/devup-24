// Serves a built 체험판 the way GitHub Pages does, for a local look:
//   node demo/serve.mjs <dir> [port] [base path, e.g. /devup-24]
// The query is ignored; /path finds the file or /path.html, a folder answers with a redirect to
// /path/ and then its index.html, anything else gets 404.html. Under a base path only addresses
// inside it are served.
import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import { extname, join, normalize } from 'node:path'

const [dir, port = '4173', base = ''] = process.argv.slice(2)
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
const isFile = (file) => existsSync(file) && statSync(file).isFile()
function find(path) {
  if (base && path !== base && !path.startsWith(base + '/')) return {}
  const rel = path.slice(base.length) || '/'
  const at = join(dir, normalize(decodeURIComponent(rel)))
  if (isFile(at)) return { file: at }
  if (!rel.endsWith('/') && isFile(at + '.html')) return { file: at + '.html' }
  if (isFile(join(at, 'index.html')))
    return rel.endsWith('/')
      ? { file: join(at, 'index.html') }
      : { redirect: path + '/' }
  return {}
}
http
  .createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405)
      return res.end()
    }
    const [path, query] = (req.url ?? '/').split('?')
    const { file, redirect } = find(path)
    if (redirect) {
      res.writeHead(301, { location: redirect + (query ? '?' + query : '') })
      return res.end()
    }
    const status = file ? 200 : 404
    const send = file ?? join(dir, '404.html')
    res.writeHead(status, {
      'content-type': types[extname(send)] ?? 'application/octet-stream',
    })
    // A rebuild may take the file away mid-way; end the answer instead of stopping the server.
    createReadStream(send)
      .on('error', () => res.end())
      .pipe(res)
  })
  .listen(Number(port), () =>
    process.stdout.write('http://localhost:' + port + '\n'),
  )
