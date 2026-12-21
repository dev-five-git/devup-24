import { describe, expect, it } from 'bun:test'

import { jsonAt, layOut, pickedLine } from '../json-peek'

describe('json-peek', () => {
  const v = { data: { items: [{ ok: true }, { ok: false }] }, status: 'up' }

  it('walks paths like the check does', () => {
    expect(jsonAt(v, '$.status')).toBe('up')
    expect(jsonAt(v, 'data.items[1].ok')).toBe(false)
    expect(jsonAt(v, '$.data.items[5]')).toBeUndefined()
    expect(jsonAt(v, '$.missing')).toBeUndefined()
    expect(jsonAt(v, '$')).toBe(v)
    expect(jsonAt(v, 'data.items.0.ok')).toBe(true)
    expect(jsonAt(v, 'data.items.9.ok')).toBeUndefined()
    expect(jsonAt(v, 'status.x')).toBeUndefined()
    expect(jsonAt(v, 'data[0]')).toBeUndefined()
    expect(jsonAt(v, 'data.items[x]')).toBeUndefined()
    expect(jsonAt(v, 'data.items[0')).toBeUndefined()
    expect(jsonAt(v, 'data.items[0]x')).toBeUndefined()
  })

  it('says 꺼낸 값 the way the 시험 결과 does', () => {
    expect(pickedLine(v, 'status')).toBe('꺼낸 값: up')
    expect(pickedLine(v, 'data.items.0')).toBe('꺼낸 값: {"ok":true}')
    expect(pickedLine(v, 'nope')).toBe('이 위치에 값이 없습니다')
    expect(pickedLine(v, ' ')).toBeNull()
  })

  it('lays out JSON and cuts at 4KB on a character', () => {
    expect(layOut('{"a":1}')).toEqual({
      cut: false,
      isJson: true,
      json: { a: 1 },
      text: '{\n  "a": 1\n}',
    })
    expect(layOut('<html>')).toEqual({
      cut: false,
      isJson: false,
      json: undefined,
      text: '<html>',
    })
    const cut = layOut('가'.repeat(2000))
    expect(cut.cut).toBe(true)
    expect(new TextEncoder().encode(cut.text).length).toBeLessThanOrEqual(4096)
    expect([...cut.text].every((c) => c === '가')).toBe(true)
  })
})
