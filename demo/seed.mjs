// Example data for the 체험판, dated from now so 'N시간째', the graphs and the 90-day bars stay current:
//   node demo/seed.mjs <api base> <setup code> <sqlite file> <targets base>
// Through the API: the admin, channels, monitors, the status page and its notices. The monitors are
// made against demo/targets.mjs (<targets base>), so the engine's first check passes without the
// network, and paused at once: the engine then watches nothing. Their example addresses, states and
// 90 days of checks, outages, events and sent alerts go straight into SQLite (node:sqlite), one
// check per interval with no gaps, so every 가용률 and 평균 on the pages follows from the same rows.
// Prints {"now": <ms>, ...}: the moment the data stands at (demo/shim.js keeps the clock there).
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
  from: 'Devup24 <alerts@example.com>',
  host: 'smtp.example.com',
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
  emailTo: ['ops@example.com', 'cto@example.com'],
})

// What each monitor shows (`show`) and how its checks look; `make` is what the engine first
// checks (demo/targets.mjs) before it is paused.
const local = new URL(targets)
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
const MONITORS = [
  {
    key: 'shop',
    make: {
      kind: 'http',
      name: '쇼핑몰 웹사이트',
      target: targets + '/',
      tagNames: ['운영', '웹'],
      keyword: '장바구니',
      keywordRule: 'present',
    },
    show: { target: 'https://shop.example.com/' },
    ok: { message: '‘장바구니’ 글자를 찾았습니다', code: 200 },
    ms: [120, 400, 205],
    certDays: 64,
  },
  {
    key: 'pay',
    make: {
      kind: 'json',
      name: '결제 API',
      target: targets + '/api/health',
      jsonPath: 'status',
      jsonOperator: 'eq',
      jsonExpected: 'ok',
      failureThreshold: 1,
      channelIds: [slack, jandi, mail],
      tagNames: ['운영', '결제'],
    },
    show: { target: 'https://pay.example.com/health' },
    ok: { message: 'status = ok', code: 200 },
    ms: [120, 400, 170],
    certDays: 64,
  },
  {
    key: 'login',
    make: {
      kind: 'http',
      name: '회원 로그인',
      target: targets + '/login',
      tagNames: ['운영', '웹'],
    },
    show: { target: 'https://shop.example.com/login' },
    ok: { message: '응답 코드 200', code: 200 },
    ms: [120, 400, 185],
    certDays: 64,
  },
  {
    key: 'booking',
    make: {
      kind: 'http',
      name: '예약 페이지',
      target: targets + '/booking',
      intervalSeconds: 300,
      tagNames: ['웹'],
    },
    show: { target: 'https://booking.example.com/' },
    ok: { message: '응답 코드 200', code: 200 },
    ms: [120, 400, 260],
    certDays: 41,
  },
  {
    key: 'help',
    make: {
      kind: 'http',
      name: '고객센터',
      target: targets + '/',
      failureThreshold: 3,
      tagNames: ['웹'],
    },
    show: { target: 'https://help.example.com/' },
    ok: { message: '응답 코드 200', code: 200 },
    ms: [120, 400, 230],
    certDays: 77,
  },
  {
    key: 'orders',
    make: {
      kind: 'port',
      name: '주문 서버',
      target: local.hostname,
      port: Number(local.port || 80),
      tagNames: ['운영'],
    },
    show: { target: 'orders.example.com', port: 8443 },
    ok: { message: '8443 포트 열림', code: null },
    ms: [25, 110, 48],
  },
  {
    key: 'nas',
    make: {
      kind: 'ping',
      name: '사내 NAS',
      target: local.hostname,
      pingCount: 3,
      intervalSeconds: 120,
      tagNames: ['사내'],
    },
    show: { target: 'nas.example.com' },
    ok: { message: 'Ping 응답 3/3', code: null },
    ms: [18, 70, 31],
  },
  {
    key: 'dns',
    make: {
      kind: 'dns',
      name: 'example.com DNS',
      target: 'example.com',
      dnsRecordType: 'a',
      intervalSeconds: 300,
      tagNames: ['사내'],
    },
    show: { target: 'example.com' },
    ok: { message: '93.184.215.14', code: null },
    ms: [12, 80, 27],
  },
  {
    key: 'staging',
    make: {
      kind: 'http',
      name: '스테이징 서버',
      target: targets + '/',
      tagNames: ['개발'],
    },
    show: { target: 'https://staging.example.com/' },
    ok: { message: '응답 코드 200', code: 200 },
    ms: [120, 400, 290],
    certDays: 58,
  },
  {
    key: 'backup',
    make: {
      kind: 'heartbeat',
      name: '야간 백업',
      intervalSeconds: 86400,
      timeoutSeconds: 3600,
      tagNames: ['사내'],
    },
    show: {},
  },
]
const id = {}
for (const m of MONITORS) {
  id[m.key] = (await call('POST', '/api/monitors', { ...common, ...m.make })).id
  m.id = id[m.key]
  m.interval = m.make.intervalSeconds ?? common.intervalSeconds
  m.channels = m.make.channelIds ?? common.channelIds
  m.failureThreshold = m.make.failureThreshold ?? common.failureThreshold
}
// The engine stops a paused monitor's task; nothing is checked from here on.
for (const m of MONITORS) await call('POST', '/api/monitors/' + m.id + '/pause')
await new Promise((r) => setTimeout(r, 1000))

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
const kstHour = (ms) => new Date(ms + 9 * 3_600_000).getUTCHours()
// The same numbers every build of the same day.
function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// What the API and engine wrote so far (first checks, pause events) gives way to the history.
db.exec('BEGIN')
for (const table of [
  'check_result',
  'monitor_event',
  'notification_log',
  'incident',
  'system_event',
])
  db.exec('DELETE FROM ' + table)
db.exec('COMMIT')

// Outages: [monitor, days ago, from, minutes, 실패 이유, status code]. 'now' is the one going on.
const LIVE_MINUTES = 134
const OUTAGES = [
  ['pay', 'now', null, LIVE_MINUTES, '시간 초과 10초', null],
  ['pay', 17, '10:00', 95, '응답 코드 503', 503],
  ['shop', 19, '14:10', 10, '시간 초과 10초', null],
  ['booking', 23, '09:00', 40, '연결 거부', null],
  ['login', 41, '02:15', 25, '응답 코드 502', 502],
  ['orders', 63, '18:30', 6, '연결 거부', null],
].map(([key, daysAgo, from, minutes, cause, status]) => {
  const start = daysAgo === 'now' ? now - minutes * MIN : kst(daysAgo, from)
  return {
    key,
    start,
    end: daysAgo === 'now' ? null : start + minutes * MIN,
    minutes,
    cause,
    status,
  }
})
const PAUSED_AT = kst(3, '18:20')
// 고객센터 missed its last check once: 확인 중 until it fails twice more or answers.
const HICCUP = 'help'

const check = db.prepare(
  'INSERT INTO check_result (monitor_id, checked_at, ok, latency_ms, status_code, message, in_maintenance, status, summary, duration_seconds, note) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)',
)
const first = kst(89)
const last = {}
db.exec('BEGIN')
for (const m of MONITORS) {
  if (m.make.kind === 'heartbeat') continue
  const rnd = random(m.id * 7919 + Math.floor(now / DAY))
  const [lo, hi, mid] = m.ms
  const span = hi - lo
  let drift = 0
  const step = m.interval * 1000
  const end = m.key === 'staging' ? PAUSED_AT : now
  // Line the checks up on the interval, the last one just before now.
  let t = end - Math.floor(rnd() * Math.min(step, 50_000)) - 5_000
  const times = []
  for (; t >= first; t -= step) times.push(t)
  times.reverse()
  const outages = OUTAGES.filter((o) => o.key === m.key)
  let failures = 0
  let successes = 0
  times.forEach((at, i) => {
    const out = outages.find(
      (o) => at >= o.start && (o.end === null || at < o.end),
    )
    const hiccup = m.key === HICCUP && i === times.length - 1
    if (out || hiccup) {
      failures++
      successes = 0
      const cause = out ? out.cause : '시간 초과 10초'
      const status = failures >= m.failureThreshold ? 'down' : 'pending'
      check.run(
        m.id,
        iso(at),
        0,
        null,
        out?.status ?? null,
        cause,
        status,
        cause,
        null,
        null,
      )
      last[m.key] = { at, ms: null, status, failures, successes }
      return
    }
    failures = 0
    successes++
    // Busier in the day (10~22시), a slow drift and the odd slow answer, inside [lo, hi].
    const hour = kstHour(at)
    const day = Math.sin(((hour - 10) / 24) * 2 * Math.PI)
    drift = drift * 0.92 + (rnd() - 0.5) * span * 0.08
    const spike = rnd() < 0.01 ? rnd() * span * 0.5 : 0
    const ms = Math.round(
      Math.min(
        hi,
        Math.max(
          lo,
          mid + day * span * 0.12 + drift + spike + (rnd() - 0.5) * span * 0.1,
        ),
      ),
    )
    check.run(
      m.id,
      iso(at),
      1,
      ms,
      m.ok.code,
      m.ok.message,
      'up',
      m.ok.message,
      null,
      null,
    )
    last[m.key] = { at, ms, status: 'up', failures, successes }
  })
}
// 야간 백업: one signal a night when the job ends (03:00 + 25~38분), the note it sends with it.
{
  const m = MONITORS.find((x) => x.key === 'backup')
  const rnd = random(m.id * 7919 + Math.floor(now / DAY))
  for (let d = 89; d >= 0; d--) {
    const seconds = 1500 + Math.floor(rnd() * 780)
    const at = kst(d, '03:00') + Math.floor(rnd() * 120) * 1000 + seconds * 1000
    const gb = (41 + (89 - d) * 0.04 + rnd() * 0.6).toFixed(1)
    if (at > now) continue
    check.run(
      m.id,
      iso(at),
      1,
      null,
      null,
      '신호를 받았습니다',
      'up',
      '신호를 받았습니다',
      seconds,
      `백업 ${gb}GB 완료`,
    )
    last.backup = { at, ms: null, status: 'up', failures: 0, successes: 90 - d }
  }
}
db.exec('COMMIT')

// Outages, their events and the alerts sent for them (all delivered).
const incident = db.prepare(
  'INSERT INTO incident (monitor_id, started_at, resolved_at, cause, note, last_notified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
)
const event = db.prepare(
  'INSERT INTO monitor_event (customer_id, monitor_id, kind, message, occurred_at) VALUES (?, ?, ?, ?, ?)',
)
const sent = db.prepare(
  'INSERT INTO notification_log (channel_id, monitor_id, incident_id, event, success, error, sent_at, alert_at, attempt) VALUES (?, ?, ?, ?, 1, NULL, ?, ?, 1)',
)
const lasted = (minutes) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h === 0
    ? `지속 ${m}분`
    : m === 0
      ? `지속 ${h}시간`
      : `지속 ${h}시간 ${m}분`
}
const NOTES = {
  pay: '데이터베이스 연결 수 한도를 늘려 같은 장애가 다시 생기지 않게 했습니다.',
}
let openIncident = null
db.exec('BEGIN')
for (const o of OUTAGES) {
  const m = MONITORS.find((x) => x.key === o.key)
  const opened = o.start + (m.failureThreshold - 1) * m.interval * 1000
  const r = incident.run(
    m.id,
    iso(o.start),
    o.end === null ? null : iso(o.end),
    o.cause,
    o.end === null ? null : (NOTES[o.key] ?? null),
    iso(opened + 2000),
    iso(o.start),
  )
  const incidentId = Number(r.lastInsertRowid)
  if (o.end === null) openIncident = incidentId
  event.run(customerId, m.id, 'down', o.cause, iso(opened))
  for (const c of m.channels)
    sent.run(
      c,
      m.id,
      incidentId,
      'down',
      iso(opened + 1500 + c * 300),
      iso(opened),
    )
  if (o.end !== null) {
    event.run(customerId, m.id, 'up', lasted(o.minutes), iso(o.end))
    for (const c of m.channels)
      sent.run(
        c,
        m.id,
        incidentId,
        'up',
        iso(o.end + 1500 + c * 300),
        iso(o.end),
      )
  }
}
event.run(customerId, id.staging, 'paused', '바꾼 사람: admin', iso(PAUSED_AT))
// Each channel was tried once when it was added.
const added = kst(98, '14:20')
for (const c of [slack, jandi, mail])
  db.prepare(
    'INSERT INTO notification_log (channel_id, monitor_id, incident_id, event, success, error, sent_at, alert_at, attempt) VALUES (?, NULL, NULL, ?, 1, NULL, ?, ?, 1)',
  ).run(c, 'test', iso(added + c * 90_000), iso(added + c * 90_000))

// Where each monitor stands now, with its example address and certificate.
const update = db.prepare(
  'UPDATE monitor SET target = ?, port = ?, status = ?, consecutive_failures = ?, consecutive_successes = ?, last_checked_at = ?, last_latency_ms = ?, cert_expires_at = ?, cert_issuer = ?, created_at = ?, updated_at = NULL WHERE id = ?',
)
for (const m of MONITORS) {
  const l = last[m.key]
  const status = m.key === 'staging' ? 'paused' : l.status
  update.run(
    m.show.target ?? null,
    m.show.port ?? null,
    status,
    l.failures,
    l.successes,
    iso(l.at),
    l.ms,
    m.certDays ? iso(kst(-m.certDays, '09:00')) : null,
    m.certDays ? "Let's Encrypt R11" : null,
    iso(kst(100, '11:00') + m.id * 4 * MIN),
    m.id,
  )
}
for (const c of [slack, jandi, mail])
  db.prepare('UPDATE notification_channel SET created_at = ? WHERE id = ?').run(
    iso(added + c * 60_000),
    c,
  )
db.exec('COMMIT')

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
  footer: '문의: support@example.com',
  isPublished: true,
  monitors: [
    { monitorId: id.shop, displayName: '쇼핑몰', groupName: '고객 서비스' },
    { monitorId: id.pay, displayName: '결제', groupName: '고객 서비스' },
    { monitorId: id.login, displayName: '로그인', groupName: '고객 서비스' },
    { monitorId: id.booking, displayName: '예약', groupName: '고객 서비스' },
    { monitorId: id.help, displayName: '고객센터', groupName: '고객 서비스' },
    {
      monitorId: id.orders,
      displayName: '주문 처리',
      groupName: '내부 시스템',
    },
  ],
})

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
    affected: [id.pay],
    incidentId: openIncident ?? undefined,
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
    affected: [id.pay],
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
    affected: [id.booking],
  },
  [{ state: 'resolved', body: '서버를 다시 시작해 정상으로 돌아왔습니다.' }],
)
// Their times: the live one follows the outage; the finished ones sit on their outage days.
const times = db.prepare(
  'UPDATE status_notice_update SET created_at = ? WHERE id = ?',
)
const shift = (noticeId, startMs, stepMin) => {
  const ups = db
    .prepare(
      'SELECT id FROM status_notice_update WHERE status_notice_id = ? ORDER BY id',
    )
    .all(noticeId)
  ups.forEach((u, i) => times.run(iso(startMs + i * stepMin * MIN), u.id))
  const lastAt = startMs + (ups.length - 1) * stepMin * MIN
  db.prepare(
    'UPDATE status_notice SET created_at = ?, resolved_at = CASE WHEN state = ? THEN ? ELSE NULL END WHERE id = ?',
  ).run(iso(startMs), 'resolved', iso(lastAt), noticeId)
}
const liveOutage = OUTAGES.find((o) => o.end === null)
shift(live, liveOutage.start + 9 * MIN, 52)
shift(done, kst(17, '10:05'), 40)
shift(booked, kst(23, '09:06'), 30)

const count = (sql) => db.prepare(sql).get().n
process.stdout.write(
  JSON.stringify({
    now,
    page: page.id,
    monitors: MONITORS.length,
    checks: count('SELECT count(*) AS n FROM check_result'),
    openIncident,
    notices: [live, done, booked],
  }) + '\n',
)
