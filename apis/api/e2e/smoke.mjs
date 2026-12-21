// Devup24 API end-to-end smoke test against a running server (fresh data directory).
// Usage: node apis/api/e2e/smoke.mjs http://127.0.0.1:8000 <setup code from the server log>
// Needs outbound HTTPS (checks https://devfive.kr).
const base = process.argv[2]
const code = process.argv[3]
let cookie = ''
const results = []
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra })
}
async function call(method, path, body, opts = {}) {
  const headers = { 'content-type': 'application/json' }
  if (cookie && !opts.noCookie) headers.cookie = cookie
  const init = { method, headers }
  if (body !== undefined) init.body = JSON.stringify(body)
  const r = await fetch(base + path, init)
  const sc = r.headers.get('set-cookie')
  if (sc) cookie = sc.split(';')[0]
  let json = null
  const text = await r.text()
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: r.status, json, text }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let r = await call('GET', '/api/setup')
check(
  'setup status needsSetup',
  r.status === 200 && r.json.needsSetup === true,
  r.json,
)
r = await call('GET', '/api/monitors')
check('protected route needs session', r.status === 401, r.json)
r = await call('POST', '/api/setup', {
  setupCode: '00000000',
  username: 'admin',
  password: 'devup24-pass!',
  customerName: '데브파이브(사내)',
})
check(
  'wrong setup code rejected',
  r.status === 400 && r.json.code === 'wrong_setup_code',
  r.json,
)
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin',
  password: 'short',
  customerName: 'x',
})
check('setup validation 422', r.status === 422, r.text.slice(0, 200))
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin123456',
  password: 'ADMIN123456',
  customerName: 'x',
})
check('password must differ from username', r.status === 422, r.json)
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'ops.team',
  password: 'devup24-pass!',
})
check('username is letters and digits only', r.status === 422, r.json)
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'abc',
  password: 'devup24-pass!',
})
check('username needs 4 characters', r.status === 422, r.text.slice(0, 200))
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin',
  password: 'devup24-pass!',
  timezone: 'Asia Seoul',
})
check('setup rejects a malformed time zone', r.status === 422, r.json)
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin',
  password: 'devup24-pass!',
})
check(
  'setup completes with cookie',
  r.status === 200 && cookie.startsWith('devup24_session='),
  r.json,
)
r = await call('POST', '/api/setup', {
  setupCode: code,
  username: 'admin2',
  password: 'devup24-pass!',
  customerName: 'x',
})
check('setup cannot run twice', r.status === 409, r.json)
r = await call('GET', '/api/auth/me')
check('me', r.status === 200 && r.json.username === 'admin', r.json)
r = await call('GET', '/api/customers')
const customerId = r.json?.[0]?.id
check(
  'default customer',
  r.status === 200 &&
    r.json.length === 1 &&
    r.json[0].isDefault &&
    r.json[0].name === '기본',
  r.json,
)
r = await call('GET', '/api/settings')
check(
  'setup stores language and time zone',
  r.status === 200 &&
    r.json.language === 'ko' &&
    r.json.timezone === 'Asia/Seoul',
  r.json,
)
r = await call('PUT', '/api/settings/general', {
  language: 'ko',
  timezone: 'Bad Zone',
})
check('general settings reject a malformed time zone', r.status === 422, r.json)
r = await call('PUT', '/api/settings/general', {
  language: 'en',
  timezone: 'UTC',
})
check(
  'general settings saved',
  r.status === 200 && r.json.language === 'en' && r.json.timezone === 'UTC',
  r.json,
)
await call('PUT', '/api/settings/general', {
  language: 'ko',
  timezone: 'Asia/Seoul',
})

r = await call('POST', '/api/channels', {
  customerId,
  name: 'Slack #장애알림',
  kind: 'slack',
  webhookUrl: 'https://example.com/hooks/abcd1234',
  isDefault: true,
})
const channelId = r.json?.id
check(
  'channel created masked',
  r.status === 200 &&
    r.json.destination === 'https://example.com/hook…' &&
    !JSON.stringify(r.json).includes('abcd1234'),
  r.json,
)
r = await call('POST', '/api/channels', {
  customerId,
  name: 'bad',
  kind: 'slack',
  webhookUrl: 'http://insecure',
})
check('channel needs https', r.status === 422, r.json)
r = await call('POST', '/api/channels/' + channelId + '/test')
check(
  'channel test returns a worded result',
  r.status === 200 &&
    r.json.ok === false &&
    r.json.reason &&
    r.json.hint &&
    r.json.retryAfterSeconds === 10,
  r.json,
)
r = await call('POST', '/api/channels/try', {
  id: channelId,
  channel: { customerId, name: 'Slack #장애알림', kind: 'slack' },
})
check(
  'the same channel waits 10 seconds between tests',
  r.status === 429 && r.json.retryAfterSeconds >= 1,
  r.json,
)
r = await call('POST', '/api/channels/try', {
  channel: {
    customerId,
    name: '새 채널',
    kind: 'jandi',
    webhookUrl: 'https://127.0.0.1:9/hook',
  },
})
check(
  'an unsaved channel can be tried with what is typed',
  r.status === 200 && r.json.ok === false && r.json.message,
  r.json,
)
r = await call('GET', '/api/channels/' + channelId + '/monitors')
check(
  'linked monitors listed',
  r.status === 200 && Array.isArray(r.json),
  r.json,
)

const baseInput = {
  customerId,
  kind: 'http',
  intervalSeconds: 20,
  timeoutSeconds: 10,
  failureThreshold: 3,
  recoveryThreshold: 2,
  tagNames: ['운영'],
  channelIds: [],
}
r = await call('POST', '/api/monitors/test', {
  ...baseInput,
  name: 'devfive',
  target: 'https://devfive.kr',
})
check(
  'test run devfive.kr ok',
  r.status === 200 &&
    r.json.ok === true &&
    r.json.statusCode === 200 &&
    r.json.certExpiresAt,
  r.json,
)
r = await call('POST', '/api/monitors/test', {
  ...baseInput,
  name: 'kw',
  target: 'https://devfive.kr',
  keyword: 'zz-not-on-the-page-zz',
})
check(
  'keyword missing -> test fails',
  r.status === 200 &&
    r.json.ok === false &&
    r.json.message.includes('글자를 찾지 못했습니다'),
  r.json,
)
r = await call('POST', '/api/monitors/test', {
  ...baseInput,
  name: 'kw',
  target: 'https://devfive.kr',
  keyword: 'zz-not-on-the-page-zz',
  keywordRule: 'absent',
})
check(
  'keyword absent rule -> ok',
  r.status === 200 && r.json.ok === true,
  r.json,
)
r = await call('POST', '/api/monitors', {
  ...baseInput,
  name: 'devfive.kr',
  target: 'https://devfive.kr',
  tagNames: ['운영', '웹'],
})
const m1 = r.json?.id
check(
  'create http monitor',
  r.status === 200 && r.json.status === 'pending' && r.json.tags.length === 2,
  r.json && { id: r.json.id, tags: r.json.tags },
)
r = await call('POST', '/api/monitors', {
  ...baseInput,
  name: 'closed port',
  target: 'http://127.0.0.1:9/',
  failureThreshold: 1,
  channelIds: [channelId],
})
const m2 = r.json?.id
check(
  'create failing monitor with channel',
  r.status === 200 && r.json.channelIds[0] === channelId,
  r.json && r.json.channelIds,
)
r = await call('POST', '/api/monitors', {
  ...baseInput,
  name: 'batch',
  kind: 'heartbeat',
  intervalSeconds: 300,
  timeoutSeconds: 60,
})
const m3 = r.json?.id
const hb = r.json?.heartbeatPath
check(
  'create heartbeat monitor',
  r.status === 200 && /^\/api\/push\/[0-9a-f]{64}$/.test(hb || ''),
  hb,
)
r = await call('POST', '/api/monitors', {
  ...baseInput,
  name: 'bad',
  target: 'devfive.kr',
})
check('reject url without scheme', r.status === 422, r.json)
r = await call('POST', '/api/monitors', {
  ...baseInput,
  name: 'bad',
  target: 'https://a.b',
  timeoutSeconds: 30,
})
check('reject timeout >= interval', r.status === 422, r.json)
r = await call('GET', hb, undefined, { noCookie: true })
check(
  'heartbeat push accepted without session',
  r.status === 200 && r.json.ok,
  r.json,
)
r = await call('GET', '/api/push/' + 'f'.repeat(64), undefined, {
  noCookie: true,
})
check('unknown push token 404', r.status === 404, r.json)
// 04-3: the job's msg and ping; a second call within a second is recorded once.
await sleep(1100)
const signalQuery =
  '?status=up&msg=' + encodeURIComponent('백업 완료') + '&ping=720'
r = await call('GET', hb + signalQuery, undefined, { noCookie: true })
check('push with msg and ping accepted', r.status === 200 && r.json.ok, r.json)
r = await call('POST', hb + '?msg=dup', undefined, { noCookie: true })
check('push within a second answers ok', r.status === 200 && r.json.ok, r.json)
r = await call('POST', '/api/monitors', {
  ...baseInput,
  name: 'batch reports failure',
  kind: 'heartbeat',
  intervalSeconds: 300,
  timeoutSeconds: 60,
  failureThreshold: 3,
})
const m4 = r.json?.id
const hb4 = r.json?.heartbeatPath
r = await call(
  'GET',
  hb4 + '?status=down&msg=' + encodeURIComponent('디스크 부족'),
  undefined,
  { noCookie: true },
)
check('push with status=down accepted', r.status === 200 && r.json.ok, r.json)
r = await call('GET', '/api/monitors/' + m4)
check(
  'status=down is an outage at once, whatever the threshold',
  r.json?.status === 'down' &&
    r.json?.openIncident?.cause === '실패 신호 받음' &&
    r.json?.lastSignal?.ok === false &&
    r.json?.lastSignal?.note === '디스크 부족',
  r.json && { s: r.json.status, i: r.json.openIncident, l: r.json.lastSignal },
)
r = await call('GET', '/api/monitors/' + m4 + '/history')
check(
  'reported failure reads its reason and the job message',
  r.json?.items?.[0]?.text === '실패 신호 받음 · 디스크 부족',
  r.json?.items?.[0],
)
// Out of the way of the list, count and incident checks below.
r = await call('DELETE', '/api/monitors/' + m4)
check('remove the failing batch job again', r.status < 300, r.status)

await sleep(24000)
r = await call('GET', '/api/monitors?customerId=' + customerId)
const byName = Object.fromEntries((r.json || []).map((m) => [m.name, m]))
check(
  'list sorted problems first',
  r.status === 200 && r.json[0].name === 'closed port',
  (r.json || []).map((m) => [m.name, m.status]),
)
check(
  'devfive up with uptime and recent',
  byName['devfive.kr']?.status === 'up' &&
    byName['devfive.kr'].uptime24h === 100 &&
    byName['devfive.kr'].recent.length >= 1,
  byName['devfive.kr'] && {
    s: byName['devfive.kr'].status,
    u: byName['devfive.kr'].uptime24h,
  },
)
check(
  'closed port down',
  byName['closed port']?.status === 'down',
  byName['closed port']?.status,
)
check(
  'heartbeat up after push',
  byName['batch']?.status === 'up',
  byName['batch']?.status,
)
check(
  'heartbeat list shows the last signal',
  typeof byName['batch']?.lastSignalAt === 'string' &&
    byName['devfive.kr']?.lastSignalAt === null,
  byName['batch']?.lastSignalAt,
)
r = await call('GET', '/api/monitors/' + m3)
check(
  'detail carries the last signal (04-3 마지막 신호)',
  r.json?.lastSignal?.ok === true &&
    r.json.lastSignal.note === '백업 완료' &&
    r.json.lastSignal.durationSeconds === 720,
  r.json?.lastSignal,
)
r = await call('GET', '/api/monitors/' + m3 + '/history')
check(
  '받은 신호 lists the pushes once each, newest first',
  r.json?.total === 2 &&
    r.json.items[0].text === '백업 완료' &&
    r.json.items[0].durationSeconds === 720 &&
    r.json.items[1].text === '-',
  r.json && { total: r.json.total, items: r.json.items },
)
r = await call('POST', '/api/monitors/' + m3 + '/heartbeat-token')
const hbNew = r.json?.heartbeatPath
check(
  'heartbeat token rotates',
  r.status === 200 &&
    /^\/api\/push\/[0-9a-f]{64}$/.test(hbNew || '') &&
    hbNew !== hb,
  hbNew,
)
r = await call('GET', hb, undefined, { noCookie: true })
check('old push address stops at once', r.status === 404, r.json)
r = await call('GET', hbNew, undefined, { noCookie: true })
check('new push address works', r.status === 200 && r.json.ok, r.json)
r = await call(
  'POST',
  '/api/monitors/' + byName['devfive.kr']?.id + '/heartbeat-token',
)
check('only batch jobs have a push token', r.status === 404, r.json)
check(
  'check record keeps the raw refusal detail',
  (byName['closed port']?.recent.at(-1)?.message ?? '').startsWith(
    '접속하지 못했습니다: ',
  ),
  byName['closed port']?.recent.at(-1)?.message,
)
r = await call('GET', '/api/monitors/counts?customerId=' + customerId)
check(
  'counts',
  r.status === 200 && r.json.total === 3 && r.json.down === 1,
  r.json,
)
r = await call('GET', '/api/monitors/' + m1)
check(
  'detail with uptime windows and the certificate issuer',
  r.status === 200 &&
    r.json.uptime.h24 === 100 &&
    r.json.certExpiresAt &&
    typeof r.json.certIssuer === 'string' &&
    r.json.certIssuer.length > 0,
  r.json && r.json.uptime,
)
r = await call('GET', '/api/monitors/' + m1 + '/checks?hours=48')
check(
  'checks bucketed beyond 24h',
  r.status === 200 &&
    r.json.bucketSeconds === 3600 &&
    r.json.points.length >= 1,
  r.json && r.json.bucketSeconds,
)
check(
  'detail has the 24h average response time',
  typeof (await call('GET', '/api/monitors/' + m1)).json?.uptime
    ?.avgLatency24h === 'number',
)
r = await call('GET', '/api/monitors/' + m2 + '/history')
check(
  'history: newest first, ten per page, failure reason not the raw error',
  r.status === 200 &&
    r.json.pageSize === 10 &&
    r.json.total >= 1 &&
    r.json.items[0].ok === false &&
    r.json.items[0].text === '연결 거부',
  r.json && r.json.items && r.json.items[0],
)
r = await call('GET', '/api/monitors/' + m2 + '/history?pageSize=14')
check(
  'history: Mobile 360 asks for 4 + 10 rows',
  r.status === 200 && r.json.pageSize === 14,
  r.json && r.json.pageSize,
)
r = await call('GET', '/api/monitors/' + m1 + '/history?failedOnly=true')
check(
  'history: failures only',
  r.status === 200 && r.json.total === 0 && r.json.items.length === 0,
  r.json,
)
r = await call('GET', '/api/monitors/' + m2 + '/daily?days=7&offsetMinutes=540')
check(
  'daily: seven local days, today marked by the outage',
  r.status === 200 &&
    r.json.days.length === 7 &&
    r.json.days.at(-1).incidentSeconds > 0 &&
    r.json.incidentCount === 1 &&
    r.json.uptime === 0 &&
    typeof r.json.firstCheckedAt === 'string',
  r.json && { count: r.json.incidentCount, last: r.json.days?.at(-1) },
)
r = await call('GET', '/api/monitors/' + m2 + '/impact')
check(
  'delete impact counts',
  r.status === 200 &&
    r.json.checks >= 1 &&
    r.json.incidents === 1 &&
    r.json.statusPages === 0,
  r.json,
)
r = await call('GET', '/api/events?customerId=' + customerId)
check(
  'events feed has down',
  r.status === 200 &&
    r.json.some((e) => e.kind === 'down' && e.monitorName === 'closed port'),
  r.json && r.json.map((e) => e.kind),
)
check(
  'down event uses the short wording',
  r.json?.find((e) => e.kind === 'down' && e.monitorName === 'closed port')
    ?.message === '연결 거부',
  r.json?.find((e) => e.kind === 'down')?.message,
)
r = await call('GET', '/api/incidents?state=open')
const inc = r.json?.[0]
check(
  'open incident listed',
  r.status === 200 && inc?.monitorName === 'closed port',
  r.json,
)
r = await call('GET', '/api/incidents/' + inc?.id)
check(
  'incident has its checks, from the failure that opened it',
  r.status === 200 &&
    r.json.checks.some((c) => c.phase === 'started') &&
    r.json.incident.alertsSent >= 1,
  r.json,
)
r = await call('GET', '/api/incidents/' + inc?.id + '/deliveries')
check(
  'incident has delivery log',
  r.status === 200 &&
    r.json.length >= 1 &&
    r.json[0].channelName === 'Slack #장애알림' &&
    r.json[0].attempt === 1,
  r.json,
)
r = await call('PUT', '/api/incidents/' + inc?.id + '/note', {
  note: '포트 9는 일부러 닫아 둔 시험 대상',
})
check(
  'incident note saved',
  r.status === 200 && r.json.incident.note.startsWith('포트 9'),
  r.json && r.json.incident.note,
)

r = await call('POST', '/api/status-pages', {
  customerId,
  slug: 'devfive',
  title: '데브파이브 서비스 상태',
  monitors: [
    { monitorId: m1, displayName: '홈페이지', groupName: '웹' },
    { monitorId: m2 },
  ],
})
const pageId = r.json?.id
check(
  'status page created',
  r.status === 200 && r.json.monitors.length === 2,
  r.json,
)
r = await call('POST', '/api/status-pages', {
  customerId,
  slug: 'Bad Slug',
  title: 'x',
})
check('slug validated', r.status === 422, r.json)
r = await call('POST', '/api/status-pages', {
  customerId,
  slug: 'devfive',
  title: 'again',
})
check(
  'a used slug is refused in its words',
  r.status === 409 && r.json.message === '이미 쓰고 있는 주소 이름입니다',
  r.json,
)
r = await call('POST', '/api/uploads', {
  name: 'devfive-logo.svg',
  mime: 'image/svg+xml',
  data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString(
    'base64',
  ),
})
const logo = r.json
check(
  'logo uploaded',
  r.status === 200 && logo.url.startsWith('/api/public/files/'),
  r.json,
)
const page = {
  customerId,
  slug: 'devfive',
  title: '데브파이브 서비스 상태',
  // The same two monitors as when it was made: the closed port keeps it 일부 장애.
  monitors: [
    { monitorId: m1, displayName: '홈페이지', groupName: '웹' },
    { monitorId: m2 },
  ],
  logoUrl: logo?.url,
}
r = await call('PUT', '/api/status-pages/' + pageId, page)
check('a logo needs its alternative text', r.status === 422, r.json)
r = await call('PUT', '/api/status-pages/' + pageId, {
  ...page,
  logoAlt: '데브파이브 로고',
  footer: '문의: support@devfive.kr',
  language: 'ko',
})
check(
  'status page keeps its logo, footer and language',
  r.status === 200 &&
    r.json.logoAlt === '데브파이브 로고' &&
    r.json.footer &&
    r.json.language === 'ko' &&
    r.json.logo?.name === 'devfive-logo.svg' &&
    r.json.logo?.size > 0,
  r.json,
)
const file = await fetch(base + logo?.url)
check(
  'the logo is served publicly and never runs as a page',
  file.status === 200 &&
    file.headers.get('content-type') === 'image/svg+xml' &&
    (file.headers.get('content-security-policy') ?? '').includes('sandbox'),
  file.status,
)
r = await call('GET', '/api/status-pages')
check(
  'status pages say their state',
  r.status === 200 &&
    ['operational', 'degraded', 'outage', 'maintenance'].includes(
      r.json[0]?.overall,
    ),
  r.json,
)
r = await call('POST', '/api/status-pages/' + pageId + '/notices', {
  title: '시험 포트 장애',
  state: 'investigating',
  body: '확인하고 있습니다.',
  incidentId: inc?.id,
})
const noticeId = r.json?.id
check(
  'notice created',
  r.status === 200 && r.json.updates.length === 1,
  r.json && r.json.state,
)
r = await call('GET', '/api/incidents/' + inc?.id)
check(
  'incident points at the notice posted for it',
  r.status === 200 &&
    r.json.notice?.noticeId === noticeId &&
    r.json.notice?.statusPageId === pageId,
  r.json && r.json.notice,
)
r = await call('POST', '/api/notices/' + noticeId + '/updates', {
  state: 'identified',
  body: '원인을 찾았습니다.',
})
check(
  'notice update added',
  r.status === 200 &&
    r.json.state === 'identified' &&
    r.json.updates.length === 2 &&
    r.json.updates[0].body === '원인을 찾았습니다.',
  r.json && r.json.updates.map((u) => u.state),
)
r = await call('GET', '/api/public/status/devfive', undefined, {
  noCookie: true,
})
check(
  'public page without session',
  r.status === 200 &&
    r.json.overall === 'degraded' &&
    r.json.monitors[0].name === '홈페이지' &&
    r.json.monitors[0].days.length === 90 &&
    r.json.activeNotices.length === 1,
  r.json && {
    overall: r.json.overall,
    m: r.json.monitors.map((m) => [
      m.name,
      m.state,
      m.uptime90d,
      m.days.at(-1),
    ]),
  },
)
check(
  'public page hides targets',
  !r.text.includes('127.0.0.1') && !r.text.includes('devfive.kr/'),
  null,
)
{
  const notice = r.json?.activeNotices?.[0]
  const hit = r.json?.monitors?.find((m) => m.name === notice?.affected?.[0])
  check(
    '공지 names the affected service and its day shows the outage',
    notice?.affected?.length === 1 &&
      hit &&
      hit.days.at(-1).incidents.length >= 1 &&
      hit.days.at(-1).incidents[0].resolvedAt === null &&
      r.json.offsetMinutes === 540,
    { affected: notice?.affected, today: hit?.days.at(-1) },
  )
}
r = await call(
  'GET',
  '/api/public/status/devfive?offsetMinutes=-300',
  undefined,
  {
    noCookie: true,
  },
)
check(
  'public page cuts days in the asked offset',
  r.status === 200 &&
    r.json.offsetMinutes === -300 &&
    r.json.monitors[0].days.length === 90,
  r.json?.offsetMinutes,
)
r = await call('GET', '/api/public/status/nope', undefined, { noCookie: true })
check('unknown public page 404', r.status === 404, r.json)
r = await call('GET', '/api/status-pages/' + pageId + '/preview')
check(
  '08-2 preview has every monitor of the customer and the notices',
  r.status === 200 &&
    r.json.services.length >= 2 &&
    r.json.services.every((s) => s.days.length === 90) &&
    r.json.services.some((s) => s.monitorId === m1) &&
    r.json.activeNotices.length === 1 &&
    r.json.offsetMinutes === 540,
  r.json && { n: r.json.services?.length, a: r.json.activeNotices?.length },
)
r = await call('GET', '/api/status-pages/' + pageId + '/preview', undefined, {
  noCookie: true,
})
check('preview needs a session', r.status === 401, r.status)
r = await call('POST', '/api/status-pages/' + pageId + '/notices', {
  title: '홈페이지 점검 안내',
  state: 'investigating',
  body: '확인하고 있습니다.',
  affected: [m1, m1],
})
const second = r.json?.id
check(
  '08-4 notice keeps its 영향받는 서비스 once each',
  r.status === 200 && r.json.affected.length === 1 && r.json.affected[0] === m1,
  r.json && r.json.affected,
)
r = await call('GET', '/api/public/status/devfive', undefined, {
  noCookie: true,
})
check(
  'public notice names its 영향 by the page names',
  r.json?.activeNotices?.find((n) => n.id === second)?.affected?.[0] ===
    '홈페이지',
  r.json?.activeNotices?.map((n) => n.affected),
)
r = await call('PUT', '/api/notices/' + second, {
  title: '홈페이지 점검',
  affected: [m1, m2],
})
check(
  '08-5 notice title and 영향 change',
  r.status === 200 &&
    r.json.title === '홈페이지 점검' &&
    r.json.affected.length === 2,
  r.json,
)
r = await call('POST', '/api/notices/' + second + '/updates', {
  state: 'resolved',
  body: '끝났습니다.',
})
const lastUpdate = r.json?.updates?.[0]?.id
r = await call('PUT', '/api/notices/' + second + '/updates/' + lastUpdate, {
  state: 'monitoring',
  body: '조치 중입니다.',
})
check(
  '08-5 editing the newest 기록 moves the notice with it',
  r.status === 200 &&
    r.json.state === 'monitoring' &&
    r.json.resolvedAt === null &&
    r.json.updates[0].body === '조치 중입니다.',
  r.json && { state: r.json.state, resolvedAt: r.json.resolvedAt },
)
r = await call('PUT', '/api/notices/' + second + '/updates/' + lastUpdate, {
  state: 'monitoring',
  body: '가'.repeat(2001),
})
check('기록 is up to 2,000 characters', r.status === 422, r.status)
r = await call('DELETE', '/api/notices/' + second)
check('08-5 공지 삭제', r.status === 200, r.json)
r = await call('DELETE', '/api/notices/' + second)
check('a deleted notice is gone', r.status === 404, r.status)
r = await call('GET', '/api/public/status/nope', undefined, { noCookie: true })
check('unknown public page 404', r.status === 404, r.json)

r = await call('POST', '/api/monitors/bulk', {
  ids: [m1, m2, 999999],
  action: 'pause',
})
check(
  'bulk pause applies the rest and names the missing one',
  r.status === 200 &&
    r.json.changed === 2 &&
    r.json.failed.length === 1 &&
    r.json.failed[0] === 999999,
  r.json,
)
r = await call('GET', '/api/events?customerId=' + customerId)
check(
  'pause event names who did it',
  r.json?.find((e) => e.kind === 'paused')?.message === '바꾼 사람: admin',
  r.json?.find((e) => e.kind === 'paused'),
)
r = await call('POST', '/api/monitors/' + m1 + '/resume')
check(
  'resume',
  r.status === 200 && r.json.status === 'pending',
  r.json && r.json.status,
)
r = await call('DELETE', '/api/monitors/' + m3)
check('delete', r.status === 200 && r.json.id === m3, r.json)

r = await call('PUT', '/api/auth/password', {
  currentPassword: 'wrong',
  newPassword: 'devup24-new-pass',
})
check('change password needs current', r.status === 401, r.json)
r = await call('PUT', '/api/auth/password', {
  currentPassword: 'devup24-pass!',
  newPassword: 'short',
})
check(
  'short new password reads like 02-8',
  r.status === 422 && r.json.message === '비밀번호는 10자 이상이어야 합니다',
  r.json,
)
r = await call('PUT', '/api/auth/password', {
  currentPassword: 'devup24-pass!',
  newPassword: 'ADMIN',
})
check(
  'username as password is refused first by length',
  r.status === 422 && r.json.message === '비밀번호는 10자 이상이어야 합니다',
  r.json,
)
r = await call('PUT', '/api/auth/password', {
  currentPassword: 'devup24-pass!',
  newPassword: 'devup24-pass!',
})
check(
  'same password reads like 02-10',
  r.status === 422 &&
    r.json.message === '새 비밀번호는 지금 비밀번호와 달라야 합니다',
  r.json,
)
r = await call('PUT', '/api/auth/password', {
  currentPassword: 'devup24-pass!',
  newPassword: 'devup24-new-pass',
})
check('change password', r.status === 200 && r.json.ok, r.json)
r = await call('GET', '/api/auth/me')
check('current session kept after change', r.status === 200, r.json)

async function loginCookie(remember) {
  const res = await fetch(base + '/api/auth/login', {
    body: JSON.stringify({
      password: 'devup24-new-pass',
      remember,
      username: 'admin',
    }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })
  return res.headers.get('set-cookie') ?? ''
}
const remembered = await loginCookie(true)
check(
  'remember keeps the session 7 days',
  remembered.includes('Max-Age=604800'),
  remembered,
)
const browserOnly = await loginCookie(false)
check(
  'without remember the cookie ends with the browser',
  browserOnly.startsWith('devup24_session=') &&
    !browserOnly.includes('Max-Age'),
  browserOnly,
)

const saved = cookie
r = await call('POST', '/api/auth/logout')
check('logout clears session', r.status === 200, r.json)
r = await call('GET', '/api/auth/me', undefined, { noCookie: false })
cookie = saved
r = await call('GET', '/api/auth/me')
check('old session revoked', r.status === 401, r.json)
cookie = ''
for (let i = 1; i <= 4; i++) {
  r = await call('POST', '/api/auth/login', {
    username: 'admin',
    password: 'wrong',
  })
}
check(
  '4th failure still 401 with one try left',
  r.status === 401 && r.json.attemptsLeft === 1,
  r.json,
)
r = await call('POST', '/api/auth/login', {
  username: 'admin',
  password: 'wrong',
})
check(
  '5th failure locks for 15 minutes',
  r.status === 423 && r.json.retryAfterSeconds === 900,
  r.json,
)
r = await call('POST', '/api/auth/login', {
  username: 'admin',
  password: 'devup24-pass!',
})
check('locked even with right password', r.status === 423, r.json)

const failed = results.filter((x) => !x.ok)
process.stdout.write(
  `${JSON.stringify(
    { passed: results.length - failed.length, total: results.length, failed },
    null,
    1,
  )}\n`,
)
if (failed.length > 0) process.exitCode = 1
