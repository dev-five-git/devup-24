// SCR-03-8 end-to-end: 감시 서버 인터넷 이상 and 알림 발송 실패 against a running server.
// Start the server on a fresh data directory with short retries, e.g.
//   DEVUP24_DATA_DIR=/tmp/w PORT=8796 DEVUP24_NOTIFY_RETRY_SECONDS=2,4 ./target/debug/api
// then: node apis/api/e2e/warnings.mjs http://127.0.0.1:8796 <setup code from the server log>
// Uses documentation addresses (192.0.2.0/24 and friends, never answered) as unreachable
// external targets, and needs outbound HTTPS to httpbin.org for the delivery that clears.
const base = process.argv[2]
const code = process.argv[3]
let cookie = ''
const results = []
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra })
}
async function call(method, path, body) {
  const headers = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  const init = { method, headers }
  if (body !== undefined) init.body = JSON.stringify(body)
  const r = await fetch(base + path, init)
  const sc = r.headers.get('set-cookie')
  if (sc) cookie = sc.split(';')[0]
  const text = await r.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: r.status, json, text }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(what, test, seconds) {
  for (let i = 0; i < seconds; i++) {
    const r = await call('GET', what)
    if (test(r.json)) return r.json
    await sleep(1000)
  }
  return (await call('GET', what)).json
}

let r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin',
  password: 'devup24-pass!',
})
check('setup', r.status === 200, r.json)
const customerId = (await call('GET', '/api/customers')).json?.[0]?.id

r = await call('GET', '/api/system/warnings')
check(
  'no warnings on a fresh install',
  r.status === 200 && r.json.probe === null && r.json.delivery === null,
  r.json,
)

r = await call('POST', '/api/channels', {
  customerId,
  name: '#장애알림',
  kind: 'slack',
  webhookUrl: 'https://example.com/hooks/devup24-e2e',
})
const channelId = r.json?.id
check('failing channel', r.status === 200, r.json)

const input = {
  customerId,
  kind: 'http',
  intervalSeconds: 20,
  timeoutSeconds: 5,
  failureThreshold: 3,
  recoveryThreshold: 2,
  tagNames: [],
  channelIds: [channelId],
}
const external = []
for (const [name, target] of [
  ['문서 주소 1', 'http://192.0.2.1/'],
  ['문서 주소 2', 'http://198.51.100.1/'],
  ['문서 주소 3', 'http://203.0.113.1/'],
]) {
  r = await call('POST', '/api/monitors', { ...input, name, target })
  external.push(r.json?.id)
}
r = await call('POST', '/api/monitors', {
  ...input,
  name: '사내 닫힌 포트',
  target: 'http://127.0.0.1:9/',
  failureThreshold: 1,
})
const office = r.json?.id
check('monitors created', external.every(Boolean) && office, external)

const warned = await until('/api/system/warnings', (w) => w?.probe, 45)
check(
  'three external targets failing together raise the server warning',
  warned?.probe?.failed === 3 &&
    warned.probe.total === 3 &&
    warned.probe.monitors.length === 3 &&
    warned.probe.monitors.every((m) => m.reason === '시간 초과 5초'),
  warned,
)
check(
  'the private address is not counted',
  !warned?.probe?.monitors.some((m) => m.id === office),
  warned?.probe?.monitors,
)

// Past the failure threshold (3 checks at 20 s): held in 확인 중, no incidents.
await sleep(50_000)
r = await call('GET', '/api/monitors')
const status = Object.fromEntries((r.json ?? []).map((m) => [m.id, m.status]))
check(
  'external targets stay 확인 중 during the warning',
  external.every((id) => status[id] === 'pending'),
  status,
)
check('the office target still goes down', status[office] === 'down', status)
r = await call('GET', '/api/incidents?state=open')
check(
  'only the office target has an incident',
  r.json?.length === 1 && r.json[0].monitorId === office,
  r.json,
)

r = await call('GET', '/api/system/warnings')
check(
  'alerts that failed three times are reported',
  r.json?.delivery?.count >= 2 &&
    r.json.delivery.channelName === '#장애알림' &&
    r.json.delivery.channelKind === 'slack' &&
    r.json.delivery.otherChannels === 0,
  r.json?.delivery,
)

// Two paused: fewer than three external targets, so the warning ends.
r = await call('POST', '/api/monitors/bulk', {
  action: 'pause',
  ids: external.slice(0, 2),
})
check('pause two', r.status === 200, r.json)
const cleared = await until(
  '/api/system/warnings',
  (w) => w && w.probe === null,
  30,
)
check('the warning ends', cleared?.probe === null, cleared)
r = await call('GET', '/api/events?limit=20')
const recovered = r.json?.find((e) => e.kind === 'probeRecovered')
check(
  '최근 이벤트 has 감시 서버 연결 회복',
  recovered &&
    recovered.monitorId === null &&
    recovered.monitorName === '감시 서버' &&
    recovered.message.startsWith('지속 '),
  recovered,
)

// A later delivery on the channel ([시험 보내기]) clears 알림 발송 실패.
r = await call('PUT', '/api/channels/' + channelId, {
  customerId,
  name: '#장애알림',
  kind: 'slack',
  webhookUrl: 'https://httpbin.org/post',
})
check('channel fixed', r.status === 200, r.json)
r = await call('POST', '/api/channels/' + channelId + '/test')
check('시험 보내기 succeeds', r.json?.ok === true, r.json)
r = await call('GET', '/api/system/warnings')
check('delivery warning cleared', r.json?.delivery === null, r.json)

const failed = results.filter((x) => !x.ok)
process.stdout.write(
  `${JSON.stringify(
    { passed: results.length - failed.length, total: results.length, failed },
    null,
    1,
  )}\n`,
)
if (failed.length > 0) process.exitCode = 1
