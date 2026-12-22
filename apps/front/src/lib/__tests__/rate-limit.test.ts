import { describe, expect, it } from 'bun:test'

import { createLimiter, LIMIT, tooManyRequests, WINDOW_MS } from '../rate-limit'

describe('createLimiter', () => {
  it('allows 60 a minute for a key and says how long to wait after that', () => {
    const limiter = createLimiter()
    for (let i = 0; i < LIMIT; i++) expect(limiter.hit('a', 1000)).toBe(0)
    expect(limiter.hit('a', 1000)).toBe(60)
    expect(limiter.hit('a', 31_000)).toBe(30)
    expect(limiter.hit('b', 31_000)).toBe(0)
    expect(limiter.hit('a', 1000 + WINDOW_MS)).toBe(0)
  })

  it('counts from now when no time is given', () => {
    expect(createLimiter(0).hit('a')).toBe(60)
  })

  it('drops ended keys first, then the oldest, when it is full', () => {
    const ended = createLimiter(1, 2)
    ended.hit('old', 0)
    ended.hit('live', 50_000)
    ended.hit('new', WINDOW_MS)
    expect(ended.hit('live', WINDOW_MS)).toBe(50)

    const full = createLimiter(1, 2)
    full.hit('first', 0)
    full.hit('second', 1)
    full.hit('third', 2)
    expect(full.hit('second', 3)).toBe(60)
    expect(full.hit('first', 4)).toBe(0)
  })
})

it('answers in the API error shape', () => {
  expect(tooManyRequests(12)).toEqual({
    code: 'too_many_requests',
    message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요',
    retryAfterSeconds: 12,
  })
})
