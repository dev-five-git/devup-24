import { afterEach, describe, expect, it, mock } from 'bun:test'

import { cookieJar } from '../../test-preload'

const get = mock()
mock.module('@/lib/api', () => ({ serverApi: async () => ({ get }) }))
const { loadScope, newFor } = await import('@/lib/customer-data')

const customer = (id: number, name: string, timezone?: string) => ({
  downCount: 0,
  id,
  monitorCount: 1,
  name,
  statusPageCount: 0,
  timezone: timezone ?? null,
})
const a = customer(1, '데브파이브(사내)')
const b = customer(3, '가나다 복지관', 'Europe/London')
const both = [a, b]

afterEach(() => {
  get.mockReset()
  cookieJar.get.mockReset()
})

describe('newFor', () => {
  it.each([
    ['chosen in the sidebar', a, undefined, a, null],
    ['the same one in the address', a, '1', a, null],
    ['another one in the address', a, '3', b, both],
    ['전체 보기 with a customer', null, '3', b, both],
    ['전체 보기 without one: asks', null, undefined, null, both],
    ['전체 보기 with one that is gone: asks', null, '9', null, both],
  ])('%s', (_, current, asked, whose, choices) => {
    expect(newFor({ current, customers: both }, asked)).toEqual({
      customer: whose,
      customers: choices,
    })
  })
})

describe('loadScope', () => {
  it.each([
    ['the cookie names a customer', { data: both }, { value: '3' }, b, both],
    ['no cookie', { data: both }, undefined, null, both],
    ['the list could not be loaded', {}, { value: '3' }, null, []],
  ])('%s', async (_, answer, cookie, current, customers) => {
    get.mockResolvedValue(answer)
    cookieJar.get.mockReturnValue(cookie)
    expect(await loadScope()).toEqual({ current, customers })
    expect(cookieJar.get).toHaveBeenCalledWith('devup24_customer')
  })
})
