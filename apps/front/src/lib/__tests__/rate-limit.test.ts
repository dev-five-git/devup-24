import { describe, expect, it, test } from 'bun:test'

import { createLimiter, LIMIT, tooManyRequests, WINDOW_MS } from '../rate-limit'

describe('createLimiter', () => {
  // The first 61 requests came at 1,000 ms.
  test.each([
    ['one more in the same moment', 'a', 1000, 60],
    ['half a minute later', 'a', 31_000, 30],
    ['another key', 'b', 31_000, 0],
    ['a minute after the first', 'a', 1000 + WINDOW_MS, 0],
  ])('60 a minute for a key: %s', (_name, key, now, wait) => {
    const limiter = createLimiter()
    const first = Array.from({ length: LIMIT }, () => limiter.hit('a', 1000))
    expect(first).toEqual(Array(LIMIT).fill(0))
    limiter.hit('a', 1000)
    expect(limiter.hit(key, now)).toBe(wait)
  })

  it('counts from now when no time is given', () => {
    expect(createLimiter(0).hit('a')).toBe(60)
  })

  // One request a key and room for two keys: a third key came. Asked again, a key that was
  // kept has used its one request; a key that was dropped starts over.
  test.each([
    ['an ended key goes before a live one', [0, 50_000, WINDOW_MS], 1, 50],
    ['the oldest goes when all are live', [0, 1, 2], 0, 0],
    ['the newer stays when all are live', [0, 1, 2], 1, 60],
  ])('full: %s', (_name, times, key, wait) => {
    const limiter = createLimiter(1, 2)
    for (const [i, at] of times.entries()) limiter.hit(String(i), at)
    expect(limiter.hit(String(key), times[2])).toBe(wait)
  })
})

it('answers in the API error shape', () => {
  expect(tooManyRequests(12)).toEqual({
    code: 'too_many_requests',
    message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요',
    retryAfterSeconds: 12,
  })
})
