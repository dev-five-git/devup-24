import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, cleanup, fireEvent, render } from 'bun-test-env-dom'

import { page } from '@/components/public-status/__tests__/fixtures'
import { whileHeld } from '@/lib/static-copies'
import { COPY_HEADER } from '@/lib/visitor-headers'

import { requestHeaders } from '../../test-preload'

const api = { get: mock() }
mock.module('@/lib/api', () => ({ serverApi: async () => api }))
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/status-pages/1/static',
  useRouter: () => ({ push: mock(), refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: StaticExportPage } =
  await import('../app/(admin)/status-pages/[id]/static/page')
const { GET } =
  await import('../app/(admin)/status-pages/[id]/static/download/route')
const { default: StaticCopyPage, generateMetadata } =
  await import('../app/static-copy/page')

const realFetch = globalThis.fetch
beforeEach(() => api.get.mockReset())
afterEach(() => {
  globalThis.fetch = realFetch
  requestHeaders.delete(COPY_HEADER)
  cleanup()
})

async function open(over: { isPrivate?: boolean; isPublished?: boolean } = {}) {
  const { isPrivate = false, isPublished = true } = over
  api.get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/status-pages/{id}': {
        connectedDomain: null,
        isPublished,
        path: '/status/devfive',
        slug: 'devfive',
        title: '데브파이브 서비스 상태',
      },
      '/api/status-pages/{id}/visibility': { isPrivate },
    }[path],
  }))
  const { container } = render(
    await StaticExportPage({ params: Promise.resolve({ id: '1' }) }),
  )
  const main = container.querySelector('main') as HTMLElement
  const button = [...main.querySelectorAll('button')].at(
    -1,
  ) as HTMLButtonElement
  return { button, main }
}

describe('/status-pages/:id/static 정적 내보내기 (08-X1)', () => {
  it('offers the file of a page that is open', async () => {
    const { button, main } = await open()
    expect(main.querySelector('nav [aria-current="page"]')?.textContent).toBe(
      '정적 내보내기',
    )
    expect(button.textContent).toBe('지금 만들어 내려받기')
    expect(button.disabled).toBe(false)
    expect(main.textContent).toContain(
      'zip 파일을 풀어 아무 웹 서버에 올리면 같은 화면이 열립니다. 올린 뒤에는 저절로 바뀌지 않습니다.',
    )
  })

  it('says why not for a page not published (08-X1-3), 비공개 or not', async () => {
    for (const isPrivate of [false, true]) {
      const { button, main } = await open({ isPrivate, isPublished: false })
      expect(button.disabled).toBe(true)
      expect(main.textContent).toContain(
        '정적 파일로 내보낼 수 없습니다. ‘공개 설정’에서 게시를 켜면 쓸 수 있습니다.',
      )
      expect(main.textContent).toContain(
        '게시하지 않은 상태 페이지는 내려받을 수 없습니다.',
      )
      expect(main.textContent).not.toContain('비공개를 끄면')
      cleanup()
    }
  })

  it('says why not for a 비공개 one (08-X1-2)', async () => {
    const { button, main } = await open({ isPrivate: true })
    expect(button.disabled).toBe(true)
    expect(main.textContent).toContain('비공개를 끄면 쓸 수 있습니다.')
    expect(main.textContent).toContain(
      '비공개 상태 페이지는 내려받을 수 없습니다.',
    )
  })

  it('is not there for an unknown page', async () => {
    api.get.mockResolvedValue({})
    for (const id of ['x', '9'])
      await expect(
        StaticExportPage({ params: Promise.resolve({ id }) }),
      ).rejects.toThrow('notFound')
  })

  it('makes the file, says so meanwhile, and hands it over under its name', async () => {
    const { button, main } = await open()
    let answer: (res: Response) => void = () => undefined
    const asked = mock(
      (_url: string) =>
        new Promise<Response>((done) => {
          answer = done
        }),
    )
    globalThis.fetch = asked as unknown as typeof fetch
    const names: string[] = []
    const click = spyOn(
      HTMLAnchorElement.prototype,
      'click',
    ).mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download)
    })
    await act(async () => {
      fireEvent.click(button)
    })
    expect(button.textContent).toBe('만드는 중…')
    expect(button.disabled).toBe(true)
    expect(main.textContent).toContain(
      '파일을 만들고 있습니다. 다 되면 바로 내려받습니다.',
    )
    await act(async () => {
      answer(
        new Response('zip', {
          headers: {
            'content-disposition':
              'attachment; filename="devfive-status-20261221-1425.zip"',
          },
        }),
      )
    })
    expect(asked.mock.calls[0][0]).toBe('/status-pages/1/static/download')
    expect(names).toEqual(['devfive-status-20261221-1425.zip'])
    expect(button.textContent).toBe('지금 만들어 내려받기')
    click.mockRestore()
  })

  it.each([
    ['the server fails', () => new Response('', { status: 500 })],
    ['a login page comes instead', () => new Response('<html>')],
  ])('says it could not when %s, until closed', async (_, answer) => {
    const { button, main } = await open()
    globalThis.fetch = mock(async () => answer()) as unknown as typeof fetch
    await act(async () => {
      fireEvent.click(button)
    })
    expect(main.textContent).toContain(
      '파일을 만들지 못했습니다잠시 뒤 다시 해 주세요.',
    )
    await act(async () => {
      fireEvent.click(main.querySelector('[aria-label="닫기"]') as HTMLElement)
      await new Promise((done) => setTimeout(done, 200))
    })
    expect(main.textContent).not.toContain('파일을 만들지 못했습니다')
  })
})

describe('the download', () => {
  const get = (id: string) =>
    GET(new Request('http://localhost/'), { params: Promise.resolve({ id }) })

  it('is a zip that is not kept anywhere on the way', async () => {
    api.get.mockResolvedValue({ data: { slug: 'devfive' } })
    globalThis.fetch = mock(async (url: string | URL) =>
      String(url).includes('/api/public/status/')
        ? Response.json(page())
        : new Response('<html><head></head></html>'),
    ) as unknown as typeof fetch
    const res = await get('1')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/zip')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="devfive-status-20261221-1425.zip"',
    )
    expect(Buffer.from(await res.arrayBuffer()).toString('latin1', 0, 2)).toBe(
      'PK',
    )
  })

  it('is refused without a login, for no page, and for one that is not open to all', async () => {
    api.get.mockResolvedValue({ response: { status: 401 } })
    expect((await get('1')).status).toBe(401)
    expect((await get('x')).status).toBe(404)
    api.get.mockResolvedValue({ data: { slug: 'devfive' } })
    globalThis.fetch = mock(
      async () => new Response('', { status: 401 }),
    ) as unknown as typeof fetch
    const res = await get('1')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ code: 'not_public' })
  })
})

describe('/static-copy', () => {
  it('opens for nobody but this server', async () => {
    requestHeaders.set(COPY_HEADER, 'made-up')
    await expect(StaticCopyPage()).rejects.toThrow('notFound')
    expect(await generateMetadata()).toEqual({ title: '없는 주소' })
  })

  it('draws the page held for it, and tells nothing of ours in its head', async () => {
    await whileHeld(page(), async (id) => {
      requestHeaders.set(COPY_HEADER, id)
      const { container } = render(await StaticCopyPage())
      expect(
        container.querySelector('main')?.firstElementChild?.textContent,
      ).toBe('2026-12-21 14:25에 만든 사본입니다. 저절로 바뀌지 않습니다.')
      expect(container.querySelector('header')?.textContent).toBe('서비스 상태')
      expect(await generateMetadata()).toEqual({
        applicationName: null,
        description: '지금 상태와 지난 장애를 알려 드립니다.',
        metadataBase: null,
        openGraph: { siteName: '데브파이브 서비스 상태', type: 'website' },
        title: { absolute: '데브파이브 서비스 상태' },
        twitter: { card: 'summary' },
      })
    })
  })
})
