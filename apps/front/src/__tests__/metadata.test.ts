import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'

import { requestHeaders } from '../../test-preload'

const get = mock()

mock.module('@/lib/api', () => ({ serverApi: async () => ({ get }) }))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: () => undefined,
  usePathname: () => '/',
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}))

const { siteMetadata } = await import('@/lib/metadata')
const monitor = await import('@/app/(admin)/monitors/[id]/page')
const edit = await import('@/app/(admin)/monitors/[id]/edit/page')
const incident = await import('@/app/(admin)/incidents/[id]/page')

const ADDRESS = ['host', 'x-forwarded-host', 'x-forwarded-proto']
const forget = () => ADDRESS.forEach((name) => requestHeaders.delete(name))

beforeEach(() => get.mockReset())
afterEach(forget)

const APP = join(import.meta.dir, '../app')
const pages = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /(^|\/)page\.tsx$/.test(file),
)

describe('every screen says its own title', () => {
  it.each(pages)('%s', (file) => {
    expect(readFileSync(join(APP, file), 'utf8')).toMatch(
      /export (const metadata\b[^]*?title:|async function generateMetadata\b)/,
    )
  })
})

describe('siteMetadata', () => {
  it.each([
    ['its own address', { host: 'localhost:3000' }, 'http://localhost:3000/'],
    [
      'behind a proxy',
      { 'x-forwarded-host': 'watch.kr', 'x-forwarded-proto': 'https' },
      'https://watch.kr/',
    ],
    ['a host that is none', { host: 'not a host' }, undefined],
  ])('%s', async (_, headers, address) => {
    for (const [name, value] of Object.entries(headers))
      requestHeaders.set(name, value)
    const data = await siteMetadata()
    expect(data.metadataBase?.toString()).toBe(address as string)
    expect(data.title).toEqual({ default: 'Devup24', template: '%s · Devup24' })
    expect(data.openGraph).toMatchObject({
      images: [
        {
          alt: 'Devup24, 서비스 상태 확인과 장애 알림',
          height: 630,
          url: '/brand/devup24-og-1200x630.png',
          width: 1200,
        },
      ],
      siteName: 'Devup24',
    })
    expect(data.twitter).toEqual({ card: 'summary_large_image' })
  })

  it('has the picture it names, and the phone icon', () => {
    const size = (file: string) => {
      const png = readFileSync(join(APP, file))
      return [png.readUInt32BE(16), png.readUInt32BE(20)]
    }
    expect(size('../../public/brand/devup24-og-1200x630.png')).toEqual([
      1200, 630,
    ])
    expect(size('apple-icon.png')).toEqual([180, 180])
  })
})

describe('a title with the name of what is open', () => {
  const params = Promise.resolve({ id: '3' })
  it.each([
    ['감시 상세', monitor, { name: '결제 API' }, '결제 API', '감시 상세'],
    ['수정', edit, { name: '결제 API' }, '결제 API 수정', '감시 대상 수정'],
    [
      '장애 상세',
      incident,
      { incident: { monitorName: '결제 API' } },
      '결제 API 장애',
      '장애 상세',
    ],
  ])('%s', async (_, page, data, named, unnamed) => {
    get.mockResolvedValueOnce({ data })
    expect(await page.generateMetadata({ params })).toEqual({ title: named })
    get.mockResolvedValueOnce({})
    expect(await page.generateMetadata({ params })).toEqual({ title: unnamed })
  })
})
