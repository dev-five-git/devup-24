// Example data for the 체험판, relative to now so 'N시간째' and the 90-day bars stay current:
//   node demo/seed.mjs <api base> <setup code> <sqlite file> <targets base>
// <targets base> is where demo/targets.mjs answers, under the names people will see
// (CI maps them in /etc/hosts; locally http://127.0.0.1:18080 works too).
// Through the API: the admin, channels, monitors, the status page and its notices. Straight into
// SQLite (node:sqlite): 90 days of checks and the past outages, which the API cannot backdate.
import { DatabaseSync } from 'node:sqlite'

const [base, code, file, targets] = process.argv.slice(2)
if (!base || !code || !file || !targets) {
  process.stderr.write(
    'usage: node demo/seed.mjs <api> <setup code> <sqlite> <targets base>\n',
  )
  process.exit(2)
}
let cookie = ''
async function call(method, path, body) {
  const headers = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  const init = { method, headers }
  if (body !== undefined) init.body = JSON.stringify(body)
  const res = await fetch(base + path, init)
  const set = res.headers.get('set-cookie')
  if (set) cookie = set.split(';')[0]
  const text = await res.text()
  if (!res.ok)
    throw new Error(
      method + ' ' + path + ' ' + res.status + ' ' + text.slice(0, 300),
    )
  return text ? JSON.parse(text) : null
}

await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin',
  password: 'devup24-demo!',
})
const customerId = (await call('GET', '/api/customers'))[0].id
await call('PUT', '/api/settings/smtp', {
  from: 'Devup24 <alerts@devfive.kr>',
  host: 'smtp.devfive.kr',
  port: 587,
  security: 'starttls',
  username: 'alerts',
  password: 'demo-only',
})
const channel = async (name, kind, extra) =>
  (
    await call('POST', '/api/channels', {
      customerId,
      emailTo: [],
      isDefault: false,
      kind,
      name,
      webhookUrl: null,
      ...extra,
    })
  ).id
const slack = await channel('Slack #장애알림', 'slack', {
  isDefault: true,
  webhookUrl: 'https://hooks.slack.com/services/T0DEMO/B0DEMO/devup24demo',
})
const jandi = await channel('잔디 운영팀', 'jandi', {
  webhookUrl: 'https://wh.jandi.com/connect-api/webhook/0/devup24demo',
})
const mail = await channel('운영팀 메일', 'email', {
  emailTo: ['ops@devfive.kr', 'cto@devfive.kr'],
})

const common = {
  customerId,
  channelIds: [slack, jandi],
  failureThreshold: 2,
  ignoreTlsErrors: false,
  intervalSeconds: 60,
  keywordCaseSensitive: false,
  recoveryThreshold: 2,
  tagNames: [],
  timeoutSeconds: 10,
}
const host = new URL(targets)
const monitor = async (input) =>
  (await call('POST', '/api/monitors', { ...common, ...input })).id
const shop = await monitor({
  kind: 'http',
  name: '쇼핑몰 웹사이트',
  target: targets + '/',
  tagNames: ['운영', '웹'],
  keyword: '장바구니',
  keywordRule: 'present',
})
const pay = await monitor({
  kind: 'json',
  name: '결제 API',
  target: targets + '/api/health',
  jsonPath: 'status',
  jsonOperator: 'eq',
  jsonExpected: 'ok',
  failureThreshold: 1,
  channelIds: [slack, jandi, mail],
  tagNames: ['운영', '결제'],
})
const login = await monitor({
  kind: 'http',
  name: '회원 로그인',
  target: targets + '/login',
  tagNames: ['운영', '웹'],
})
const booking = await monitor({
  kind: 'http',
  name: '예약 페이지',
  target: targets + '/booking',
  intervalSeconds: 300,
  tagNames: ['웹'],
})
const orders = await monitor({
  kind: 'port',
  name: '주문 서버',
  target: host.hostname,
  port: Number(host.port || 80),
  tagNames: ['운영'],
})
const nas = await monitor({
  kind: 'ping',
  name: '사내 NAS',
  target: host.hostname,
  pingCount: 3,
  intervalSeconds: 120,
  tagNames: ['사내'],
})
const dns = await monitor({
  kind: 'dns',
  name: 'devfive.kr DNS',
  target: 'devfive.kr',
  dnsRecordType: 'a',
  intervalSeconds: 300,
  tagNames: ['사내'],
})
const backup = await call('POST', '/api/monitors', {
  ...common,
  kind: 'heartbeat',
  name: '야간 백업',
  intervalSeconds: 86400,
  timeoutSeconds: 3600,
  tagNames: ['사내'],
})
await call(
  'GET',
  backup.heartbeatPath +
    '?status=up&msg=' +
    encodeURIComponent('백업 42GB 완료'),
)

const page = await call('POST', '/api/status-pages', {
  customerId,
  slug: 'devfive',
  title: '데브파이브 서비스 상태',
  description:
    '데브파이브가 운영하는 서비스의 지금 상태와 지난 장애를 알려 드립니다.',
  logoUrl: null,
  logoAlt: null,
  language: 'ko',
  timezone: 'Asia/Seoul',
  footer: '문의: support@devfive.kr',
  isPublished: true,
  monitors: [
    { monitorId: shop, displayName: '쇼핑몰', groupName: '고객 서비스' },
    { monitorId: pay, displayName: '결제', groupName: '고객 서비스' },
    { monitorId: login, displayName: '로그인', groupName: '고객 서비스' },
    { monitorId: booking, displayName: '예약', groupName: '고객 서비스' },
    { monitorId: orders, displayName: '주문 처리', groupName: '내부 시스템' },
  ],
})

// History. The API wrote its own rows already; keep their timestamp shape.
const db = new DatabaseSync(file)
db.exec('PRAGMA busy_timeout = 10000')
const MIN = 60_000
const DAY = 86_400_000
const now = Date.now()
const iso = (ms) => new Date(ms).toISOString().replace('Z', '+00:00')
// Seoul midnight N days ago, plus hh:mm.
const kst = (daysAgo, hhmm = '00:00') => {
  const today = new Date(
    new Date(now + 9 * 3_600_000).toISOString().slice(0, 10) +
      'T' +
      hhmm +
      ':00+09:00',
  )
  return today.getTime() - daysAgo * DAY
}
const check = db.prepare(
  'INSERT INTO check_result (monitor_id, checked_at, ok, latency_ms, status_code, in_maintenance, status) VALUES (?, ?, ?, ?, ?, 0, ?)',
)
const all = [shop, pay, login, booking, orders, nas, dns]
db.exec('BEGIN')
for (const m of all)
  for (let d = 1; d <= 89; d++)
    for (const h of ['03:00', '09:00', '15:00', '21:00'])
      check.run(m, iso(kst(d, h)), 1, 80 + ((m * 37 + d * 11) % 160), 200, 'up')
db.exec('COMMIT')

const outage = (m, daysAgo, from, minutes, cause) => {
  const start = kst(daysAgo, from)
  const end = start + minutes * MIN
  db.exec('BEGIN')
  // A check a minute through the day, failing inside the outage: the day's 가용률 follows.
  for (let t = kst(daysAgo); t < kst(daysAgo) + DAY; t += MIN) {
    const down = t >= start && t < end
    check.run(
      m,
      iso(t),
      down ? 0 : 1,
      down ? null : 120,
      down ? 503 : 200,
      down ? 'down' : 'up',
    )
  }
  db.prepare(
    'INSERT INTO incident (monitor_id, started_at, resolved_at, cause, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(m, iso(start), iso(end), cause, iso(start))
  db.exec('COMMIT')
}
outage(pay, 17, '10:00', 95, '응답 코드 503')
outage(shop, 19, '14:10', 10, '시간 초과 10초')
outage(booking, 23, '09:00', 40, '연결 거부')
outage(login, 41, '02:15', 25, '응답 코드 502')
outage(orders, 63, '18:30', 6, '연결 거부')

// The payment outage going on now: the engine opens it at its first failed check; then it is
// moved back to 2시간 14분 ago.
for (let i = 0; i < 150; i++) {
  const found = db
    .prepare(
      'SELECT id FROM incident WHERE monitor_id = ? AND resolved_at IS NULL',
    )
    .get(pay)
  if (found) break
  await new Promise((r) => setTimeout(r, 1000))
}
const since = now - 134 * MIN
db.exec('BEGIN')
for (let t = since; t < now; t += MIN)
  check.run(pay, iso(t), 0, null, 503, 'down')
db.prepare(
  'UPDATE incident SET started_at = ?, created_at = ? WHERE monitor_id = ? AND resolved_at IS NULL',
).run(iso(since), iso(since), pay)
db.exec('COMMIT')
const open = db
  .prepare(
    'SELECT id FROM incident WHERE monitor_id = ? AND resolved_at IS NULL',
  )
  .get(pay)

// Notices: the one going on (from the outage) and two finished ones.
const notice = async (input, records) => {
  const n = await call(
    'POST',
    '/api/status-pages/' + page.id + '/notices',
    input,
  )
  for (const r of records)
    await call('POST', '/api/notices/' + n.id + '/updates', r)
  return n.id
}
const live = await notice(
  {
    title: '결제 지연',
    state: 'investigating',
    body: '일부 결제가 늦게 처리되고 있습니다. 원인을 확인하고 있습니다.',
    affected: [pay],
    incidentId: open?.id ?? undefined,
  },
  [
    {
      state: 'identified',
      body: '결제 대행사 연동 서버의 응답이 늦어진 것을 확인했습니다. 복구 작업 중입니다.',
    },
  ],
)
const done = await notice(
  {
    title: '결제 오류',
    state: 'investigating',
    body: '결제가 실패하고 있습니다. 확인하고 있습니다.',
    affected: [pay],
  },
  [
    { state: 'identified', body: '데이터베이스 연결이 끊긴 것을 찾았습니다.' },
    {
      state: 'resolved',
      body: '연결을 복구했고 결제가 정상으로 돌아왔습니다.',
    },
  ],
)
const booked = await notice(
  {
    title: '예약 페이지 접속 지연',
    state: 'investigating',
    body: '예약 페이지가 열리지 않습니다.',
    affected: [booking],
  },
  [{ state: 'resolved', body: '서버를 다시 시작해 정상으로 돌아왔습니다.' }],
)
// Their times: the live one follows the outage; the finished ones sit on their outage days.
const times = db.prepare(
  'UPDATE status_notice_update SET created_at = ? WHERE id = ?',
)
const shift = (id, startMs, stepMin) => {
  const ups = db
    .prepare(
      'SELECT id FROM status_notice_update WHERE status_notice_id = ? ORDER BY id',
    )
    .all(id)
  ups.forEach((u, i) => times.run(iso(startMs + i * stepMin * MIN), u.id))
  const last = startMs + (ups.length - 1) * stepMin * MIN
  db.prepare(
    'UPDATE status_notice SET created_at = ?, resolved_at = CASE WHEN state = ? THEN ? ELSE NULL END WHERE id = ?',
  ).run(iso(startMs), 'resolved', iso(last), id)
}
shift(live, since + 9 * MIN, 52)
shift(done, kst(17, '10:05'), 40)
shift(booked, kst(23, '09:06'), 30)

process.stdout.write(
  JSON.stringify({
    page: page.id,
    monitors: all.length + 1,
    openIncident: open?.id,
    notices: [live, done, booked],
  }) + '\n',
)
