// SCR-03-10 end-to-end: 새 버전 안내 against a running server and a stand-in release feed.
// The script serves the feed itself on the given port; start the server pointing at it:
//   DEVUP24_DATA_DIR=/tmp/u PORT=8792 DEVUP24_RELEASES_URL=http://127.0.0.1:8788/latest ./target/debug/api
// then: node apis/api/e2e/update.mjs http://127.0.0.1:8792 <setup code> 8788
import { createServer } from 'node:http'

const [base, code, feedPort] = process.argv.slice(2)
let release = null
const feed = createServer((_req, res) => {
  if (!release) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(release))
}).listen(Number(feedPort), '127.0.0.1')

let cookie = ''
const results = []
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra })
}
async function call(method, path, body) {
  const headers = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  const init = { headers, method }
  if (body !== undefined) init.body = JSON.stringify(body)
  const r = await fetch(base + path, init)
  const sc = r.headers.get('set-cookie')
  if (sc) cookie = sc.split(';')[0]
  const text = await r.text()
  try {
    return { json: JSON.parse(text), status: r.status }
  } catch {
    return { json: null, status: r.status }
  }
}

let r = await call('POST', '/api/setup', {
  password: 'devup24-pass!',
  setupCode: code,
  username: 'admin',
})
check('setup', r.status === 200, r.json)

r = await call('GET', '/api/system/update')
check(
  'nothing before the first check',
  r.status === 200 &&
    r.json.current &&
    r.json.latest === null &&
    !r.json.available &&
    !r.json.show &&
    r.json.enabled,
  r.json,
)
r = await call('POST', '/api/system/update/check')
check(
  'no release yet (404) is not an error',
  r.json?.latest === null && !r.json.error,
  r.json,
)

release = {
  body: '버그 수정',
  draft: false,
  html_url: 'https://github.com/dev-five-git/devup-24/releases/tag/v99.0.0',
  name: 'v99.0.0',
  prerelease: false,
  tag_name: 'v99.0.0',
}
r = await call('POST', '/api/system/update/check')
check(
  'a newer release shows the banner',
  r.json?.latest?.version === '99.0.0' &&
    r.json.latest.security === false &&
    r.json.latest.notesUrl === release.html_url &&
    r.json.available &&
    r.json.show,
  r.json,
)
r = await call('POST', '/api/system/update/dismiss', { version: '99.0.0' })
check('✕ hides it', r.json?.available && !r.json.show, r.json)
await call('POST', '/api/auth/logout')
r = await call('POST', '/api/auth/login', {
  password: 'devup24-pass!',
  username: 'admin',
})
r = await call('GET', '/api/system/update')
check(
  'a closed ordinary release stays closed after login',
  r.json?.available && !r.json.show,
  r.json,
)

release = {
  ...release,
  body: '- [security] 세션 쿠키',
  html_url: release.html_url.replace('99.0.0', '99.1.0'),
  name: 'v99.1.0',
  tag_name: 'v99.1.0',
}
r = await call('POST', '/api/system/update/check')
check(
  'a security release shows',
  r.json?.latest?.security === true && r.json.show,
  r.json,
)
r = await call('POST', '/api/system/update/dismiss', { version: '99.1.0' })
check('✕ hides it for this session', !r.json?.show, r.json)
await call('POST', '/api/auth/logout')
await call('POST', '/api/auth/login', {
  password: 'devup24-pass!',
  username: 'admin',
})
r = await call('GET', '/api/system/update')
check(
  'the security release comes back at the next login',
  r.json?.show === true,
  r.json,
)

r = await call('PUT', '/api/system/update', { enabled: false })
check(
  'turning the check off hides the banner',
  r.json?.enabled === false && !r.json.show && !r.json.available,
  r.json,
)
r = await call('PUT', '/api/system/update', { enabled: true })
check('and on again shows it', r.json?.show === true, r.json)

release = { ...release, prerelease: true, tag_name: 'v100.0.0' }
r = await call('POST', '/api/system/update/check')
check('pre-releases are not offered', r.json?.latest === null, r.json)

feed.close()
r = await call('POST', '/api/system/update/check')
check(
  'an unreachable feed is reported, not thrown',
  r.status === 200 && r.json?.error,
  r.json,
)

const failed = results.filter((x) => !x.ok)
process.stdout.write(
  `${JSON.stringify({ failed, passed: results.length - failed.length, total: results.length }, null, 1)}\n`,
)
if (failed.length > 0) process.exitCode = 1
