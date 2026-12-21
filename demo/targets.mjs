// Stand-in services for the 체험판's example monitors: node demo/targets.mjs [port]
// The shop and login pages answer; the payment API is down (503), so the demo has an outage.
import http from 'node:http'

const port = Number(process.argv[2] ?? 18080)
const pages = {
  '/': [
    200,
    'text/html; charset=utf-8',
    '<h1>데브파이브 쇼핑</h1><p>장바구니</p>',
  ],
  '/login': [200, 'text/html; charset=utf-8', '<form><h1>로그인</h1></form>'],
  '/booking': [200, 'text/html; charset=utf-8', '<h1>예약하기</h1>'],
  '/api/health': [
    503,
    'application/json',
    '{"status":"degraded","db":"timeout"}',
  ],
  '/api/orders/health': [200, 'application/json', '{"status":"ok"}'],
}
http
  .createServer((req, res) => {
    const [status, type, body] = pages[(req.url ?? '/').split('?')[0]] ?? [
      404,
      'text/plain',
      'not found',
    ]
    res.writeHead(status, { 'content-type': type })
    res.end(body)
  })
  .listen(port, '0.0.0.0', () =>
    process.stdout.write('demo targets on ' + port + '\n'),
  )
