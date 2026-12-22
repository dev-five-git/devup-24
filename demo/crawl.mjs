// Static 체험판 (demo) from a running Devup24 with example data:
//   DEMO_NOW=<ms> DEMO_SETUP_HTML=<file> node demo/crawl.mjs <front base> <session cookie> <out dir>
// Follows the links of every admin and public screen (queries too), saves each page as HTML and
// as the screen data the app fetches when it moves there without a new document (React Server
// Components: navigation and prefetch, answered by demo/shim.js), copies the built front's static files, snapshots the public status JSON the page polls, and
// puts demo/shim.js first in every page (see there for what it does in the browser).
// DEMO_NOW is when the example data stands (apis/api/src/demo.rs); DEMO_SETUP_HTML is 처음 설정 saved
// before the setup. 로그인 is saved signed out; the reads the screens make through a server action
// (연결된 감시 대상) are saved with their answers.
// DEMO_ORIGIN is the 체험판's own address: the server's address on the screens (신호 주소, 공개
// 주소) becomes it. Until it is decided, an example address stands in.
import { createHash } from 'node:crypto'
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import { changeRows, pageData, readRows } from './flight.mjs'

const [base, cookie, out] = process.argv.slice(2)
if (!base || !cookie || !out) {
  process.stderr.write(
    'usage: node demo/crawl.mjs <front base> <cookie> <out dir>\n',
  )
  process.exit(2)
}
const here = import.meta.dirname
const front = join(here, '..', 'apps', 'front', 'dist', 'client')
const ORIGIN = (
  process.env.DEMO_ORIGIN || 'https://devup24.example.com'
).replace(/\/$/, '')
// DEVUP24_BASE_PATH: the path the front was built under (GitHub Pages serves the 체험판 at
// /devup-24/). Pages are kept here by their path in the app ('/monitors/2'); full() is the
// address the browser has.
const BASE = process.env.DEVUP24_BASE_PATH || ''
const full = (path) =>
  BASE && (path === '/' || path.startsWith('/?'))
    ? BASE + path.slice(1)
    : BASE + path
// The screens also write the address without its scheme (상태 페이지 목록's 공개 주소).
const bare = (url) => url.replace(/^https?:\/\//, '')
const local = (text) =>
  text
    .replaceAll(base + BASE, ORIGIN)
    .replaceAll(base, ORIGIN)
    .replaceAll(bare(base) + BASE, bare(ORIGIN))
    .replaceAll(bare(base), bare(ORIGIN))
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
const data = new Map() // url -> its screen data: a line of headers, then the payload
const queries = {} // "/path?query" -> "/__demo/q/<id>.html"
const perPath = new Map()
const failed = []

function normal(href) {
  if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href))
    return null
  const url = new URL(href.replaceAll('&amp;', '&'), base + '/')
  if (url.origin !== new URL(base).origin) return null
  if (BASE && (url.pathname === BASE || url.pathname.startsWith(BASE + '/')))
    url.pathname = url.pathname.slice(BASE.length) || '/'
  if (SKIP.test(url.pathname)) return null
  url.hash = ''
  url.searchParams.delete('_rsc')
  if (Number(url.searchParams.get('page') ?? 1) > MAX_PAGE_NUMBER) return null
  // 휴대폰 확인 기록 더 보기 (?more=N) goes on as long as the history does; a few presses will do.
  if (Number(url.searchParams.get('more') ?? 0) > MAX_PAGE_NUMBER) return null
  url.searchParams.sort()
  return url.pathname + url.search
}

// Asked as a link reader (KakaoTalk, Slack): titles and shared pictures then come in <head>,
// where those look; a browser gets them later in the page.
const READER = { 'user-agent': 'facebookexternalhit/1.1' }

async function get(url) {
  const res = await fetch(base + full(url), {
    headers: { ...READER, cookie },
    redirect: 'manual',
  })
  if (res.status >= 300 && res.status < 400) {
    const to = normal(res.headers.get('location') ?? '')
    return { redirect: to }
  }
  if (!res.ok) return { status: res.status }
  return { html: await res.text() }
}

// The request the app's router makes for a screen: the same address with _rsc.
async function screenData(url) {
  const res = await fetch(
    base + full(url) + (url.includes('?') ? '&' : '?') + '_rsc',
    {
      headers: { cookie, accept: 'text/x-component', rsc: '1' },
      redirect: 'manual',
    },
  )
  const type = res.headers.get('content-type') ?? ''
  if (!res.ok || !type.startsWith('text/x-component')) {
    failed.push('data ' + url + ' ' + res.status + ' ' + type)
    return
  }
  const headers = { 'content-type': type }
  for (const [k, v] of res.headers)
    if (k.startsWith('x-vinext-')) headers[k] = v
  try {
    data.set(
      url,
      JSON.stringify(headers) + '\n' + changeRows(await res.text(), local),
    )
  } catch (error) {
    failed.push('data ' + url + ' ' + error.message)
  }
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
  await screenData(url)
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
// Every page's screen data is /__demo/data/<id>.txt. Keys are the address as the browser has it.
const screens = {} // "/path?query" -> <id>
for (const url of pages.keys()) {
  const id = createHash('sha1').update(url).digest('hex').slice(0, 12)
  if (url.includes('?')) queries[full(url)] = BASE + '/__demo/q/' + id + '.html'
  if (data.has(url)) {
    screens[full(url)] = id
    write(join(out, '__demo/data', id + '.txt'), data.get(url))
  }
}
const shim = '<script src="' + BASE + '/__demo/shim.js"></script>'
// Signed out: 로그인 as visitors would see it, 처음 설정 as it was before the setup.
const signedOut = new Map()
{
  const res = await fetch(base + full('/login'), {
    headers: READER,
    redirect: 'manual',
  })
  if (res.ok) signedOut.set('/login', await res.text())
  else failed.push('/login ' + res.status)
  if (process.env.DEMO_SETUP_HTML)
    signedOut.set('/setup', readFileSync(process.env.DEMO_SETUP_HTML, 'utf8'))
}
for (const [url, html] of [...pages, ...signedOut]) {
  const self = url.includes('?')
    ? '<script>window.__DEVUP24_DEMO_SELF__=' +
      JSON.stringify(full(url)) +
      '</script>'
    : ''
  const doc = local(html).replace(/<head>/, '<head>' + self + shim)
  try {
    readRows(pageData(doc))
  } catch (error) {
    failed.push('page ' + url + ' ' + error.message)
  }
  const file = url.includes('?')
    ? join(out, queries[full(url)].slice(BASE.length))
    : join(out, url === '/' ? 'index.html' : url.slice(1) + '/index.html')
  write(file, doc)
}

// What the browser asks for later: the built front's files and the public page's JSON.
// Built under BASE, the front keeps its own files (_next) in a folder of that name; on Pages the
// site's root already is BASE.
const nested = BASE && join(front, BASE.slice(1))
cpSync(front, out, {
  recursive: true,
  filter: (src) => !nested || !(src + '/').startsWith(nested + '/'),
})
if (nested) cpSync(nested, out, { recursive: true })
// Stylesheets name public files from the root (the font): under BASE they need it too.
if (BASE) {
  const css = join(out, '_next', 'static', 'css')
  for (const name of readdirSync(css)) {
    if (!name.endsWith('.css')) continue
    const file = join(css, name)
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(
        new RegExp('url\\(([\'"]?)/(?!' + BASE.slice(1) + '/)', 'g'),
        (_, q) => 'url(' + q + BASE + '/',
      ),
    )
  }
}
for (const [url, html] of pages) {
  const slug = /^\/status\/([^/?]+)$/.exec(url)?.[1]
  if (!slug) continue
  const res = await fetch(
    base + full('/api/public/status/' + slug) + '?offsetMinutes=540',
  )
  if (res.ok)
    write(
      join(out, 'api/public/status', decodeURIComponent(slug)),
      local(await res.text()),
    )
  void html
}
const missing = await fetch(base + full('/status/__not-a-page__'), {
  headers: READER,
})
write(
  join(out, '404.html'),
  local(await missing.text()).replace(/<head>/, '<head>' + shim),
)
for (const name of ['favicon.ico', 'apple-icon.png']) {
  const icon = await fetch(base + full('/' + name))
  if (!icon.ok) throw new Error(`${name} ${icon.status}`)
  write(join(out, name), Buffer.from(await icon.arrayBuffer()))
}

// Server actions that only read: their answers, by action name and the arguments sent.
const READ_ACTIONS = ['linkedMonitors']
const reads = {}
{
  const chunks = join(nested || front, '_next', 'static', 'chunks')
  const ids = {}
  for (const name of readdirSync(chunks)) {
    if (!name.endsWith('.js')) continue
    const js = readFileSync(join(chunks, name), 'utf8')
    for (const m of js.matchAll(/[`'"]([0-9a-f]{6,}#(\w+))[`'"]/g))
      if (READ_ACTIONS.includes(m[2])) ids[m[2]] = m[1]
  }
  const channels = await (
    await fetch(base + full('/api/channels'), { headers: { cookie } })
  ).json()
  const calls = { linkedMonitors: channels.map((c) => [c.id]) }
  for (const name of READ_ACTIONS) {
    if (!ids[name]) {
      failed.push('action ' + name + ' not found in the build')
      continue
    }
    reads[name] = {}
    for (const args of calls[name]) {
      const body = JSON.stringify(args)
      const res = await fetch(base + full('/channels'), {
        method: 'POST',
        headers: {
          cookie,
          accept: 'text/x-component',
          rsc: '1',
          'content-type': 'text/plain;charset=UTF-8',
          'x-rsc-action': ids[name],
          'next-action': ids[name],
        },
        body,
      })
      const headers = {}
      for (const [k, v] of res.headers)
        if (k === 'content-type' || k.startsWith('x-vinext-')) headers[k] = v
      if (res.ok) reads[name][body] = { headers, body: await res.text() }
      else failed.push('action ' + name + ' ' + body + ' ' + res.status)
    }
  }
}
write(
  join(out, '__demo/shim.js'),
  readFileSync(join(here, 'shim.js'), 'utf8')
    .replace('{} // QUERIES', JSON.stringify(queries))
    .replace('{} // SCREENS', JSON.stringify(screens))
    .replace('{} // READS', JSON.stringify(reads))
    .replace('0 // NOW', String(Number(process.env.DEMO_NOW) || 0))
    .replace("'' // BASE", JSON.stringify(BASE)),
)
write(join(out, '.nojekyll'), '')
process.stdout.write(
  JSON.stringify(
    {
      pages: pages.size,
      queries: Object.keys(queries).length,
      data: data.size,
      failed,
    },
    null,
    1,
  ) + '\n',
)
// Anything missing or unreadable is a screen that stops: better yesterday's 체험판 than that.
if (failed.length) process.exit(1)
