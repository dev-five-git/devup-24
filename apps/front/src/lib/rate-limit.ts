/** NFR-004: 60 requests a minute for one key (a visitor's address or a 신호 주소). */
export const LIMIT = 60
/** For an address many visitors may share (강유진 12-22): a 장애 must not close the page to all. */
export const SHARED_LIMIT = 600
export const WINDOW_MS = 60_000
/** 09-6-3. Here, not beside its component: metadata cannot read a 'use client' file. */
export const TOO_MANY_TITLE = '잠시 후 다시 열어 주세요'
export const TOO_MANY_WHY = '요청이 많아 잠시 멈췄습니다.'
/** Keys kept at once, so made-up addresses cannot fill the memory. */
export const MAX_KEYS = 10_000

export interface Limiter {
  /** Counts one request. 0: go on; otherwise the seconds until the key may ask again. */
  hit(key: string, now?: number): number
}

/** Counts in this process: the screens are one process, and a restart starts over. */
export function createLimiter(limit = LIMIT, maxKeys = MAX_KEYS): Limiter {
  const windows = new Map<string, { count: number; endsAt: number }>()

  function makeRoom(now: number) {
    if (windows.size < maxKeys) return
    for (const [key, { endsAt }] of windows)
      if (endsAt <= now) windows.delete(key)
    // Still full: the oldest go first (a Map keeps the order of insertion).
    for (const key of windows.keys()) {
      if (windows.size < maxKeys) break
      windows.delete(key)
    }
  }

  return {
    hit(key, now = Date.now()) {
      let current = windows.get(key)
      if (!current || current.endsAt <= now) {
        windows.delete(key)
        makeRoom(now)
        current = { count: 0, endsAt: now + WINDOW_MS }
        windows.set(key, current)
      }
      current.count += 1
      return current.count > limit
        ? Math.ceil((current.endsAt - now) / 1000)
        : 0
    },
  }
}

/** The API's error shape (apis/api/src/error.rs), so callers read one kind of error. */
export function tooManyRequests(retryAfterSeconds: number) {
  return {
    code: 'too_many_requests',
    message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요',
    retryAfterSeconds,
  }
}
