import { describe, expect, it, test } from 'bun:test'

import {
  API_DOCS,
  curl,
  findOp,
  inputOf,
  opId,
  toldTitle,
  typedJson,
} from '@/lib/api-docs'

const HOST = 'https://monitor.example.com'
const ops = API_DOCS.groups.flatMap((g) => g.ops)
const rows = (parts: { rows: { name: string }[] }[]) =>
  parts.flatMap((p) => p.rows.map((r) => r.name))

describe('the words of the API 문서', () => {
  it('has eight chapters, and a # of its own for each address', () => {
    expect(API_DOCS.groups.map((g) => [g.name, g.ops.length])).toEqual([
      ['감시 대상', 8],
      ['장애', 3],
      ['알림 채널', 5],
      ['상태 페이지', 5],
      ['공지', 6],
      ['점검 일정', 7],
      ['고객', 1],
      ['태그', 1],
    ])
    expect(new Set(ops.map(opId)).size).toBe(ops.length)
    expect(opId(findOp('POST', '/monitors/{id}/pause'))).toBe(
      'post-monitors-id-pause',
    )
    expect(() => findOp('GET', '/settings')).toThrow('GET /settings')
  })

  it('says nothing of 네이버웍스, which is hidden, nor of what only the screens send', () => {
    const all = JSON.stringify(API_DOCS)
    for (const word of ['naver', '네이버', 'savedId', '—'])
      expect(all).not.toContain(word)
  })

  test.each(ops.map((op) => [`${op.method} ${op.path}`, op] as const))(
    '%s: every value has a form and a meaning, once in its table',
    (_, op) => {
      for (const part of [...op.sends, ...op.tells, { rows: op.asks ?? [] }]) {
        for (const row of part.rows) {
          expect([row.name, row.form, row.means].every((w) => w.trim())).toBe(
            true,
          )
          // The mark beside the name says it (명세 103:45639).
          expect(row.form).not.toContain('필수')
        }
      }
      for (const table of [op.sends, op.tells])
        expect(new Set(rows(table)).size).toBe(rows(table).length)
      expect(rows(op.sends).length > 0).toBe(!!op.example.sends)
      // The box over a PUT that empties what is left out (14-3-2).
      if (op.method === 'PUT' && /빼면/.test(JSON.stringify(op.errors)))
        expect(op.warn?.title ?? op.sends.length).toBeTruthy()
    },
  )
})

describe('curl', () => {
  it('is the drawn command (14 99:23234), its body by stdin', () => {
    expect(curl(HOST, findOp('POST', '/monitors')))
      .toBe(`curl https://monitor.example.com/api/v1/monitors \\
  -H "Authorization: Bearer $DEVUP24_KEY" \\
  -H "Content-Type: application/json" \\
  -d @- <<'JSON'
{
  "name": "홈페이지",
  "kind": "http",
  "target": "https://example.com",
  "intervalSeconds": 60,
  "timeoutSeconds": 10,
  "failureThreshold": 3,
  "recoveryThreshold": 1
}
JSON`)
  })

  test.each([
    [
      'GET',
      '/monitors/{id}/checks',
      'curl "https://monitor.example.com/api/v1/monitors/1/checks?limit=5" ',
    ],
    ['GET', '/tags', 'curl https://monitor.example.com/api/v1/tags '],
    [
      'POST',
      '/channels/{id}/test',
      'curl -X POST https://monitor.example.com/api/v1/channels/2/test ',
    ],
    [
      'PUT',
      '/monitors/{id}',
      'curl -X PUT https://monitor.example.com/api/v1/monitors/1 ',
    ],
    [
      'DELETE',
      '/monitors/{id}',
      'curl -X DELETE https://monitor.example.com/api/v1/monitors/1 ',
    ],
  ] as const)('%s %s', (method, path, start) => {
    expect(curl(HOST, findOp(method, path))).toStartWith(start)
  })

  test.each(ops.map((op) => [`${op.method} ${op.path}`, op] as const))(
    '%s can be pasted as it is',
    (_, op) => {
      const command = curl(HOST, op)
      const url = /https:[^\s"]+/.exec(command)?.[0] ?? ''
      expect(url).not.toMatch(/[{}]/)
      // Nothing but ASCII in what the shell hands to curl as arguments: see curl().
      const [args, body] = command.split(" <<'JSON'\n")
      expect(args).toMatch(/^[\x20-\x7e\n]+$/)
      expect(body?.endsWith('\nJSON') ?? !op.example.sends).toBe(true)
      expect(body ? JSON.parse(body.slice(0, -5)) : undefined).toEqual(
        op.example.sends,
      )
    },
  )
})

describe('typedJson', () => {
  test.each([
    [null, 'null'],
    [[2, 3], '[2, 3]'],
    [[], '[]'],
    [{ a: ['x'] }, '{\n  "a": ["x"]\n}'],
    [
      { a: [{ b: 1, c: 'd' }] },
      '{\n  "a": [\n    { "b": 1, "c": "d" }\n  ]\n}',
    ],
    [{ a: { b: [1] } }, '{\n  "a": {\n    "b": [1]\n  }\n}'],
  ])('%j', (value, text) => {
    expect(typedJson(value)).toBe(text)
  })
})

describe('toldTitle', () => {
  test.each([
    [{ told: {} }, '응답 200 (일부)'],
    [{ told: {}, whole: true }, '응답 200'],
    [
      { told: {}, toldTitle: '보내지 못했을 때' },
      '응답 200 · 보내지 못했을 때 (일부)',
    ],
  ])('%j', (example, title) => {
    expect(toldTitle(example)).toBe(title)
  })
})

describe('inputOf', () => {
  test.each([
    // [address, shown, what the link says of the rest]
    ['POST', '/monitors', 7, '선택 값 22개'],
    ['PUT', '/monitors/{id}', 3, '나머지 값 26개'],
    // Its first words tell to send isPublished: it is not to be looked for in the fold (하린 12/23).
    ['POST', '/status-pages', 7, '나머지 값 6개'],
    ['PUT', '/status-pages/{id}', 7, '나머지 값 6개'],
    // starts and ends, or repeat: nobody may miss that one of them is needed.
    ['POST', '/maintenances', 15, ''],
    ['PUT', '/maintenances/{id}', 15, ''],
    ['POST', '/channels', 6, ''],
    ['PUT', '/incidents/{id}/note', 1, ''],
    ['GET', '/monitors', 0, ''],
  ] as const)('%s %s', (method, path, shown, rest) => {
    const input = inputOf(findOp(method, path))
    expect(rows(input.shown)).toHaveLength(shown)
    expect(input.rest).toBe(rest)
    expect(input.folded.length > 0).toBe(!!rest)
  })
})
