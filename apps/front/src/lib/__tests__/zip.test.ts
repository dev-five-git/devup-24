import { inflateRawSync } from 'node:zlib'

import { expect, it } from 'bun:test'

import { zip } from '../zip'

it('packs text, keeps what is packed already, and says when they were made', () => {
  const text = Buffer.from('상태 '.repeat(200))
  const small = Buffer.from([1, 2, 3])
  const made = zip(
    [
      { data: text, name: 'index.html' },
      { data: small, name: 'fonts/글꼴.woff2' },
    ],
    '2026-12-24 15:07',
  )
  const end = made.subarray(-22)
  expect(end.subarray(0, 4).toString('latin1')).toBe('PK\x05\x06')
  expect(end.readUInt16LE(10)).toBe(2)
  let at = end.readUInt32LE(16)
  const read = [0, 1].map(() => {
    expect(made.toString('latin1', at, at + 4)).toBe('PK\x01\x02')
    const [method, time, date] = [10, 12, 14].map((n) =>
      made.readUInt16LE(at + n),
    )
    const [packed, size] = [20, 24].map((n) => made.readUInt32LE(at + n))
    const length = made.readUInt16LE(at + 28)
    const name = made.toString('utf8', at + 46, at + 46 + length)
    const local = made.readUInt32LE(at + 42)
    expect(made.toString('latin1', local, local + 4)).toBe('PK\x03\x04')
    const from = local + 30 + length
    const data = made.subarray(from, from + packed)
    at += 46 + length
    return {
      data: method ? inflateRawSync(data) : Buffer.from(data),
      date: [(date >> 9) + 1980, (date >> 5) & 15, date & 31],
      method,
      name,
      size,
      time: [time >> 11, (time >> 5) & 63],
    }
  })
  const when = { date: [2026, 12, 24], time: [15, 7] }
  expect(read).toEqual([
    { ...when, data: text, method: 8, name: 'index.html', size: text.length },
    { ...when, data: small, method: 0, name: 'fonts/글꼴.woff2', size: 3 },
  ])
})
