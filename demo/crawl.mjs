// Static 체험판 (demo) from a running Devup24 with example data:
//   node demo/crawl.mjs <front base> <session cookie> <out dir>
// Follows the links of every admin and public screen (queries too), saves each page as HTML,
// copies the built front's static files, snapshots the public status JSON the page polls, and
// puts demo/shim.js first in every page (see there for what it does in the browser).
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [base, cookie, out] = process.argv.slice(2)
if (!base || !cookie || !out) {
  process.stderr.write(
    'usage: node demo/crawl.mjs <front base> <cookie> <out dir>\n',
  )
  process.exit(2)
}
const here = import.meta.dirname
const front = join(here, '..', 'apps', 'front', 'dist', 'client')
const MAX_PAGES = 1500
// Long lists page on and on (확인 기록 of 90 days); the first pages are enough to try paging.
const MAX_PAGE_NUMBER = 3
const MAX_QUERIES_PER_PATH = 150
const MAX_FORM_COMBINATIONS = 200
// Pages that need JS or a form to reach; their links lead everywhere else.
const START = [
  '/',
  '/incidents',
  '/channels',
  '/status-pages',
  '/settings',
  '/monitors/new',
  ...['http', 'json', 'port', 'ping', 'dns', 'heartbeat'].map(
    (k) => '/monitors/new?kind=' + k,
  ),
]
const SKIP =
  /^\/(api|_next|fonts|icons|brand|login|setup|logout)(\/|$)|\.[a-z0-9]+$/i

const pages = new Map() // url -> html
const queries = {} // "/path?query" -> "/__demo/q/<id>.html"
const perPath = new Map()
const failed = []

function normal(href) {
  if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href))
    return null
  const url = new URL(href.replaceAll('&amp;', '&'), base + '/')
  if (url.origin !== new URL(base).origin) return null
  if (SKIP.test(url.pathname)) return null
  url.hash = ''
  url.searchParams.delete('_rsc')
  if (Number(url.searchParams.get('page') ?? 1) > MAX_PAGE_NUMBER) return null
  url.searchParams.sort()
  return url.pathname + url.search
}

async function get(url) {
  const res = await fetch(base + url, {
    headers: { cookie },
    redirect: 'manual',
  })
  if (res.status >= 300 && res.status < 400) {
    const to = normal(res.headers.get('location') ?? '')
    return { redirect: to }
  }
  if (!res.ok) return { status: res.status }
  return { html: await res.text() }
}

// GET forms (장애 이력 조건, 감시 종류 고르기): every combination of their choices, as the browser
// would send them; text boxes keep what they hold.
function formUrls(html) {
  const urls = []
  for (const form of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)) {
    const action = /\saction="(\/[^"]*)"/.exec(form[1])?.[1]
    if (!action || /\smethod="post"/i.test(form[1])) continue
    const fields = []
    const body = form[2]
    for (const select of body.matchAll(
      /<select\b[^>]*\sname="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g,
    )) {
      const values = [
        ...select[2].matchAll(/<option\b[^>]*\svalue="([^"]*)"/g),
      ].map((o) => o[1])
      fields.push([select[1], values])
    }
    const radios = new Map()
    for (const input of body.matchAll(/<input\b([^>]*)>/g)) {
      const attrs = input[1]
      const name = /\sname="([^"]+)"/.exec(attrs)?.[1]
      if (!name) continue
      const type = /\stype="([^"]+)"/.exec(attrs)?.[1] ?? 'text'
      const value = /\svalue="([^"]*)"/.exec(attrs)?.[1] ?? ''
      if (type === 'radio')
        radios.set(name, [...(radios.get(name) ?? []), value])
      else if (type === 'checkbox') {
        if (/\schecked/.test(attrs)) fields.push([name, [value || 'on']])
      } else if (type !== 'submit' && type !== 'button')
        fields.push([name, [value]])
    }
    for (const [name, values] of radios) fields.push([name, values])
    let combos = [[]]
    for (const [name, values] of fields) {
      combos = combos.flatMap((c) => values.map((v) => [...c, [name, v]]))
      if (combos.length > MAX_FORM_COMBINATIONS)
        combos = combos.slice(0, MAX_FORM_COMBINATIONS)
    }
    for (const c of combos) {
      const query = new URLSearchParams(
        c.map(([k, v]) => [k, v.replaceAll('&amp;', '&')]),
      )
      urls.push(action + (c.length ? '?' + query : ''))
    }
  }
  return urls
}

const queue = [...START]
const seen = new Set(queue)
while (queue.length > 0 && pages.size < MAX_PAGES) {
  const url = queue.shift()
  const page = await get(url)
  if (page.redirect) {
    if (!seen.has(page.redirect)) {
      seen.add(page.redirect)
      queue.push(page.redirect)
    }
    continue
  }
  if (!page.html) {
    failed.push(url + ' ' + page.status)
    continue
  }
  pages.set(url, page.html)
  const links = [
    ...[...page.html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)].map((m) => m[1]),
    ...formUrls(page.html),
  ]
  for (const link of links) {
    const next = normal(link)
    if (!next || seen.has(next)) continue
    const path = next.split('?')[0]
    if (next.includes('?')) {
      const n = perPath.get(path) ?? 0
      if (n >= MAX_QUERIES_PER_PATH) continue
      perPath.set(path, n + 1)
    }
    seen.add(next)
    queue.push(next)
  }
}

function write(file, body) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, body)
}

// Query pages live under /__demo/q/; the shim sends the browser there and puts the address back.
for (const url of pages.keys()) {
  if (url.includes('?')) {
    queries[url] =
      '/__demo/q/' +
      createHash('sha1').update(url).digest('hex').slice(0, 12) +
      '.html'
  }
}
const shim = '<script src="/__demo/shim.js"></script>'
for (const [url, html] of pages) {
  const self = url.includes('?')
    ? '<script>window.__DEVUP24_DEMO_SELF__=' +
      JSON.stringify(url) +
      '</script>'
    : ''
  const doc = html.replace(/<head>/, '<head>' + self + shim)
  const file = url.includes('?')
    ? join(out, queries[url])
    : join(out, url === '/' ? 'index.html' : url.slice(1) + '/index.html')
  write(file, doc)
}

// What the browser asks for later: the built front's files and the public page's JSON.
cpSync(front, out, { recursive: true })
for (const [url, html] of pages) {
  const slug = /^\/status\/([^/?]+)$/.exec(url)?.[1]
  if (!slug) continue
  const res = await fetch(
    base + '/api/public/status/' + slug + '?offsetMinutes=540',
  )
  if (res.ok)
    write(
      join(out, 'api/public/status', decodeURIComponent(slug)),
      await res.text(),
    )
  void html
}
const missing = await fetch(base + '/status/__not-a-page__')
write(
  join(out, '404.html'),
  (await missing.text()).replace(/<head>/, '<head>' + shim),
)
const icon = await fetch(base + '/favicon.ico')
if (icon.ok)
  write(join(out, 'favicon.ico'), Buffer.from(await icon.arrayBuffer()))
write(
  join(out, '__demo/shim.js'),
  readFileSync(join(here, 'shim.js'), 'utf8').replace(
    '{} // QUERIES',
    JSON.stringify(queries),
  ),
)
write(join(out, '.nojekyll'), '')
process.stdout.write(
  JSON.stringify(
    { pages: pages.size, queries: Object.keys(queries).length, failed },
    null,
    1,
  ) + '\n',
)
