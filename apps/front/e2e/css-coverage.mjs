// Checks that every class in the server-rendered HTML has a rule in the stylesheets
// the page links. Catches styles lost by CSS chunking (a component's CSS only shipped
// with another page's client chunk).
// Usage: node apps/front/e2e/css-coverage.mjs http://127.0.0.1:3000 /setup /login ...
// Signed-in screens: COOKIE='devup24_session=...' node apps/front/e2e/css-coverage.mjs ... /
const [base, ...paths] = process.argv.slice(2)
const headers = process.env.COOKIE ? { cookie: process.env.COOKIE } : {}
const cssCache = new Map()

async function css(href) {
  if (!cssCache.has(href)) {
    const res = await fetch(new URL(href, base))
    cssCache.set(href, res.ok ? await res.text() : '')
  }
  return cssCache.get(href)
}

function escape(name) {
  return name.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`)
}

const results = []
for (const path of paths) {
  const res = await fetch(new URL(path, base), { headers, redirect: 'manual' })
  const html = await res.text()
  const hrefs = [
    ...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g),
  ].map((m) => m[1])
  const sheets = (await Promise.all(hrefs.map(css))).join('\n')
  const classes = new Set(
    [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) =>
      m[1].split(/\s+/).filter(Boolean),
    ),
  )
  const missing = [...classes].filter(
    (name) => !new RegExp(`\\.${escape(name)}(?![a-zA-Z0-9_-])`).test(sheets),
  )
  results.push({
    classes: classes.size,
    missing,
    path,
    status: res.status,
    stylesheets: hrefs.length,
  })
}
process.stdout.write(`${JSON.stringify(results, null, 1)}\n`)
if (results.some((r) => r.missing.length > 0 || r.status !== 200))
  process.exitCode = 1
