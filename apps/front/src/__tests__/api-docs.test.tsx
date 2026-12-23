import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  test,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { requestHeaders } from '../../test-preload'

const api = { get: mock() }
const push = mock()
let pathname = '/api-docs'
mock.module('@/lib/api', () => ({ serverApi: async () => api }))
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => pathname,
  useRouter: () => ({ push, refresh: mock(), replace: mock() }),
  useSearchParams: () => new URLSearchParams(),
}))

const { default: ApiDocsLayout } =
  await import('../app/(admin)/api-docs/layout')
const { default: ApiDocsPage } = await import('../app/(admin)/api-docs/page')
const { default: ApiRulesPage } =
  await import('../app/(admin)/api-docs/rules/page')
const group = await import('../app/(admin)/api-docs/[group]/page')
const { default: WebhookDocsPage } =
  await import('../app/(admin)/api-docs/webhook/page')

let externalUrl: string | null
beforeEach(() => {
  externalUrl = 'https://monitor.example.com'
  pathname = '/api-docs'
  push.mockReset()
  api.get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/settings': { externalUrl },
    }[path],
  }))
})
afterEach(() => {
  requestHeaders.delete('host')
  window.history.replaceState(null, '', '#')
})

const props = (name: string) => ({ params: Promise.resolve({ group: name }) })
const open = async (name: string) =>
  render(await group.default(props(name))).container
const text = (e: Element | null | undefined) => e?.textContent ?? ''
const table = (e: Element, label: string) =>
  [
    ...(e
      .querySelector(`table[aria-label="${label}"]`)
      ?.querySelectorAll('tbody tr') ?? []),
  ].map((r) => [...r.children].map((c) => text(c)))
const headings = (e: Element) =>
  [...e.querySelectorAll(':scope > div > h4')].map(text)

describe('/api-docs around its chapters (SCR-14)', () => {
  it('lists the chapters twice: beside the text, and as a field to pick from', async () => {
    pathname = '/api-docs/incidents'
    const { container } = render(await ApiDocsLayout({ children: 'here' }))
    const nav = container.querySelector('nav[aria-label="API 문서 차례"]')
    expect([...(nav?.querySelectorAll('a') ?? [])].map(text)).toEqual([
      '시작하기',
      '공통 규칙',
      '감시 대상8',
      '장애3',
      '알림 채널5',
      '상태 페이지5',
      '공지6',
      '점검 일정7',
      '고객1',
      '태그1',
      '웹훅으로 받는 내용',
    ])
    expect(text(nav?.querySelector('[aria-current=page]'))).toBe('장애3')
    const field = container.querySelector('select') as HTMLSelectElement
    expect(field.value).toBe('/api-docs/incidents')
    fireEvent.change(field, { target: { value: '/api-docs/rules' } })
    expect(push).toHaveBeenCalledWith('/api-docs/rules')
  })

  it('hands the OpenAPI file over instead of opening it', async () => {
    const { container } = render(await ApiDocsLayout({ children: 'here' }))
    const files = [...container.querySelectorAll('a[download]')]
    expect(files.map((a) => a.getAttribute('href'))).toEqual([
      '/devup24-openapi.json',
      '/devup24-openapi.json',
    ])
  })

  it('says so when the examples have the address just opened (14-5)', async () => {
    const said = async () =>
      text(
        render(
          await ApiDocsLayout({ children: 'here' }),
        ).container.querySelector('[role=status]'),
      )
    expect(await said()).toBe('')
    externalUrl = null
    expect(await said()).toContain(
      '외부 접속 주소가 비어 있어 예시에 지금 연 주소를 적었습니다',
    )
  })
})

describe('시작하기', () => {
  it('goes from a key to its first checks, with the address of this install', async () => {
    const { container } = render(await ApiDocsPage())
    expect([...container.querySelectorAll('h3')].map(text)).toEqual([
      'API 키 발급',
      '첫 감시 만들기',
      '결과 조회',
    ])
    const code = [...container.querySelectorAll('pre')].map(text)
    expect(code[0]).toBe('read -rs DEVUP24_KEY')
    expect(code[1]).toStartWith(
      'curl https://monitor.example.com/api/v1/monitors \\\n',
    )
    expect(code[3]).toContain('/monitors/1/checks?limit=5"')
  })

  it('has the opened address without 외부 접속 주소', async () => {
    externalUrl = null
    requestHeaders.set('host', 'localhost:3000')
    const { container } = render(await ApiDocsPage())
    expect(text(container)).toContain('curl http://localhost:3000/api/v1/')
  })
})

describe('공통 규칙', () => {
  it('starts with what a PUT loses, and ends with every error', async () => {
    const { container } = render(await ApiRulesPage())
    expect([...container.querySelectorAll('h3')].map(text)).toEqual([
      '고치기 (PUT)',
      '키 넣는 법',
      '읽기 전용과 편집',
      '요청 횟수',
      '목록 넘기기',
      '같은 요청 두 번 막기',
      '시각',
      '오류',
    ])
    expect(text(container.querySelector('[role=status]'))).toStartWith(
      '고칠 때는 모든 값을 함께 보내 주세요',
    )
    expect(table(container, '오류').map((r) => r[0])).toEqual(
      '401 403 404 405 409 413 422 429 500'.split(' '),
    )
    expect(container.querySelector('#errors')).toBeTruthy()
  })
})

describe('주소 목록', () => {
  it('opens POST /monitors as drawn (14-3)', async () => {
    const container = await open('monitors')
    const row = container.querySelector('#post-monitors') as Element
    expect(text(row.querySelector('summary'))).toBe(
      'POST/monitors감시 만들기편집 키',
    )
    expect(headings(row)).toEqual(['입력', '요청 예시', '응답', '오류'])
    expect(table(row, '입력')[0]).toEqual([
      'name필수',
      '글자, 100자까지',
      '감시 이름',
    ])
    expect(
      [...row.querySelectorAll(':scope details > summary')].map(text),
    ).toEqual([
      '선택 값 22개 보기선택 값 접기',
      '응답 값 모두 보기응답 값 접기',
    ])
    const more = row.querySelector('table[aria-label="선택 값"]')
    expect(
      [...(more?.querySelectorAll('th[scope=rowgroup]') ?? [])].map(text),
    ).toEqual([
      '모든 종류',
      '웹(http)과 JSON',
      '웹(http)의 응답 글자 확인',
      'JSON의 응답 값 확인',
      '그 밖의 종류',
    ])
    expect(table(row, '오류').map((r) => r[1])).toEqual([
      'forbidden',
      'invalid_input',
    ])
  })

  it('has no 편집 키 on what only looks, and the conditions of a list first', async () => {
    const container = await open('incidents')
    const row = container.querySelector('#get-incidents') as Element
    expect(text(row.querySelector('summary'))).toBe(
      'GET/incidents장애 목록 보기',
    )
    expect(headings(row)).toEqual(['보내는 조건', '요청 예시', '응답'])
    expect(table(row, '보내는 조건').map((r) => r[0])).toEqual([
      'state',
      'monitorId',
      'days',
      'since',
    ])
    const one = container.querySelector('#get-incidents-id') as Element
    expect(table(one, 'checks의 값').map((r) => r[0])).toEqual([
      'phase',
      'step',
      'of',
      'skipped',
    ])
  })

  it('says under its name what a part of the input goes with', async () => {
    const container = await open('maintenances')
    const part = [
      ...container.querySelectorAll(
        '#post-maintenances table[aria-label="입력"] th[scope=rowgroup]',
      ),
    ].map(text)
    expect(part).toEqual([
      '한 번 하는 점검요일마다 하지 않으면 starts와 ends를 꼭 보냅니다.',
      '요일마다 하는 점검starts와 ends 대신 repeat를 보냅니다.',
      '모든 일정',
    ])
  })

  it('puts the orange box over everything else (14-3-2, 14-3-9)', async () => {
    const box = async (name: string, id: string) =>
      text((await open(name)).querySelector(`#${id} > div > :first-child`))
    expect(await box('monitors', 'put-monitors-id')).toStartWith(
      '고칠 때는 모든 값을 함께 보내 주세요',
    )
    expect(await box('channels', 'post-channels-id-test')).toStartWith(
      '보내지 못해도 응답 코드는 200입니다',
    )
  })

  test.each([
    ['monitors', '감시 대상 API'],
    ['nothing', 'API 문서'],
  ])('is titled: %s', async (name, title) => {
    expect(await group.generateMetadata(props(name))).toEqual({ title })
  })

  it('is not there for a chapter that is not', async () => {
    await expect(group.default(props('settings'))).rejects.toThrow('notFound')
  })
})

describe('/api-docs/webhook (SCR-14-4)', () => {
  it('shows what is sent, every event and every value', () => {
    const { container } = render(<WebhookDocsPage />)
    expect([...container.querySelectorAll('h2, h3')].map(text)).toEqual([
      '웹훅으로 받는 내용',
      '보내는 내용',
      'event 값',
      '값의 뜻',
      '받는 쪽이 할 일',
    ])
    const example = JSON.parse(text(container.querySelector('pre')))
    expect(example.title).toBe('[장애] 가나다 복지관 · 홈페이지')
    expect(table(container, 'event 값').map((r) => r[0])).toEqual([
      'down',
      'up',
      'renotify',
      'certExpiring',
      'probeOutage',
      'test',
    ])
    expect(table(container, '값의 뜻')).toContainEqual([
      'customer',
      'id, name',
      '이 알림 채널의 고객',
    ])
    expect(container.textContent).toContain('15초 안에 200~299로 응답해 주세요')
    expect(
      [...container.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/channels'])
  })
})

describe('the # of an address', () => {
  const details = (e: Element, id: string) =>
    e.querySelector(`#${id}`) as HTMLDetailsElement
  const toggle = (row: HTMLDetailsElement, to: boolean) =>
    act(async () => {
      row.open = to
      fireEvent(row, new Event('toggle'))
    })

  it('opens it', async () => {
    window.history.replaceState(null, '', '#put-channels-id')
    const container = await open('channels')
    expect(details(container, 'put-channels-id').open).toBe(true)
    expect(details(container, 'get-channels').open).toBe(false)
    window.history.replaceState(null, '', '#get-channels')
    await act(async () => window.dispatchEvent(new Event('hashchange')))
    expect(details(container, 'get-channels').open).toBe(true)
  })

  it('follows the one opened last', async () => {
    const container = await open('channels')
    await toggle(details(container, 'get-channels'), true)
    expect(window.location.hash).toBe('#get-channels')
    await toggle(details(container, 'post-channels'), true)
    expect(window.location.hash).toBe('#post-channels')
    // Closing another one leaves it.
    await toggle(details(container, 'get-channels'), false)
    expect(window.location.hash).toBe('#post-channels')
    await toggle(details(container, 'post-channels'), false)
    expect(window.location.hash).toBe('')
  })
})

describe('[복사] of an example (14-6)', () => {
  const writeText = mock()
  beforeEach(() => {
    writeText.mockReset()
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
  })
  const copy = async () => {
    const { container } = render(await ApiDocsPage())
    const box = container.querySelector('figure') as Element
    const button = box.querySelector('button') as HTMLButtonElement
    await act(async () => fireEvent.click(button))
    return { box, button }
  }

  it('takes all of the command', async () => {
    writeText.mockResolvedValue(undefined)
    const { button } = await copy()
    expect(writeText).toHaveBeenCalledWith('read -rs DEVUP24_KEY')
    expect(button.getAttribute('aria-label')).toBe('터미널 복사됨')
  })

  it('leaves it selected where it cannot', async () => {
    writeText.mockRejectedValue(new Error('http'))
    const { box } = await copy()
    expect(text(box.parentElement)).toContain('복사하지 못했습니다')
    expect(String(window.getSelection())).toBe('read -rs DEVUP24_KEY')
  })
})
