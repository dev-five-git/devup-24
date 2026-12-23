import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
  test,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { revalidatePath } from 'next/cache'

import { cleanupLines, cleanupWarning, dataSize } from '@/lib/cleanup'
import { retentionDays } from '@/lib/retention'

const get = mock()
const put = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ get, put }),
}))
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/settings/data',
  useRouter: () => ({ push: mock(), refresh: mock() }),
}))

const { default: DataSettingsPage } =
  await import('@/app/(admin)/settings/data/page')
const { BACKUP_DOC } = await import('../BackupCard')

const DATA = {
  bytes: 432 * 1024 * 1024,
  checkDays: 90,
  checksDeleted: 0,
  cleanedAt: null,
  failure: null,
  postgres: false,
  summaryDays: 730,
}
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim()
const button = (label: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find(
    (b) => b.textContent === label && !b.closest('dialog:not([open])'),
  ) as HTMLButtonElement
const ask = () =>
  document.querySelector('dialog[role=alertdialog][open]') as HTMLElement
const checks = () =>
  document.getElementById('retention-days') as HTMLInputElement
const summaries = () =>
  document.getElementById('summary-days') as HTMLSelectElement
const invalid = (el: Element) => el.getAttribute('aria-invalid') === 'true'
const main = () => text(document.querySelector('main'))

async function open(data: Partial<typeof DATA> | null = {}) {
  get.mockImplementation(async (path: string) => ({
    data: {
      '/api/auth/me': { username: 'admin' },
      '/api/settings': data && { timezone: 'Asia/Seoul' },
      '/api/settings/data': data && { ...DATA, ...data },
    }[path],
  }))
  render(await DataSettingsPage())
}
const press = (label: string, root?: ParentNode) =>
  act(async () => {
    fireEvent.click(button(label, root ?? document.querySelector('main')!))
  })
function type(value: string) {
  fireEvent.change(checks(), { target: { value } })
  fireEvent.blur(checks())
}
const choose = (value: number) =>
  fireEvent.change(summaries(), { target: { value: String(value) } })

let dialogs: { mockRestore: () => void }[] = []
beforeEach(() => {
  for (const m of [get, put]) m.mockReset()
  ;(revalidatePath as ReturnType<typeof mock>).mockClear()
  dialogs = [
    spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(
      function (this: HTMLDialogElement) {
        this.setAttribute('open', '')
      },
    ),
    spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute('open')
    }),
  ]
})
afterEach(() => dialogs.forEach((spy) => spy.mockRestore()))

describe('/settings/data 데이터 (SCR-13-4)', () => {
  it('shows both periods and what came of the last clean-up', async () => {
    await open()
    expect(
      document.querySelector('nav [aria-current="page"]')?.textContent,
    ).toBe('데이터')
    expect(
      [...document.querySelectorAll('main h3')].map((h) => h.textContent),
    ).toEqual(['보관 기간', '백업'])
    expect(checks().value).toBe('90일')
    expect(summaries().value).toBe('730')
    expect([...summaries().options].map((o) => o.textContent)).toEqual([
      '1년',
      '2년',
      '3년',
      '5년',
    ])
    expect(main()).toContain('데이터 용량 432MB · 아직 정리한 적이 없습니다')
  })

  it('is as on a new install when nothing could be loaded', async () => {
    await open(null)
    expect([checks().value, summaries().value]).toEqual(['90일', '730'])
    expect(main()).toContain('아직 정리한 적이 없습니다')
    expect(main()).not.toContain('데이터 용량')
  })

  test.each([
    [false, '서버를 멈추고 데이터 폴더를 복사해 백업합니다.'],
    [true, 'pg_dump로 데이터베이스를 백업하고, 새 서버에서 되살립니다.'],
  ])('tells how to back up, in Postgres: %p', async (postgres, says) => {
    await open({ postgres })
    expect(main()).toContain(says)
    const link = [...document.querySelectorAll('main a')].find((a) =>
      a.textContent?.includes('백업·복구 방법 보기'),
    )
    expect(link?.getAttribute('href')).toBe(BACKUP_DOC)
    expect(link?.getAttribute('target')).toBe('_blank')
  })

  it('refuses days out of 7~730 under the field and focuses it', async () => {
    await open()
    type('3')
    await press('저장')
    expect(put).not.toHaveBeenCalled()
    expect(main()).toContain('7~730 사이의 숫자로 넣어 주세요')
    expect(invalid(checks())).toBe(true)
    expect(document.activeElement).toBe(checks())
    // Typing again clears it; the unit comes back as it is left.
    type('31')
    expect(invalid(checks())).toBe(false)
    expect(checks().value).toBe('31일')
  })

  it('never keeps the summaries shorter, whichever was changed (13-4-3)', async () => {
    const says = '확인 기록 보관 기간보다 짧게 정할 수 없습니다'
    await open()
    choose(365)
    expect(main()).not.toContain(says)
    type('730')
    expect(main()).toContain(says)
    expect(invalid(summaries())).toBe(true)
    await press('저장')
    expect(document.activeElement).toBe(summaries())
    expect(ask()).toBeNull()
    expect(put).not.toHaveBeenCalled()
    choose(730)
    expect(main()).not.toContain(says)
  })

  const AFTER =
    '한 시간 안에 지워지고 되돌릴 수 없습니다. 지운 자리는 새 기록이 다시 씁니다. 데이터 용량이 바로 줄지는 않습니다.취소줄이기'
  test.each([
    [
      '30',
      730,
      `확인 기록 보관 기간을 90일에서 30일로 줄일까요?30일보다 오래된 확인 기록은 ${AFTER}`,
    ],
    [
      '90',
      365,
      `요약 보관 기간을 2년에서 1년으로 줄일까요?1년보다 오래된 요약, 장애 이력, 알림 발송 기록은 ${AFTER}`,
    ],
    [
      '30',
      365,
      `보관 기간을 줄일까요?확인 기록: 90일 → 30일요약, 장애 이력, 알림 발송 기록: 2년 → 1년새 기간보다 오래된 기록은 ${AFTER}`,
    ],
  ])('asks before %s일 and %p', async (days, summaryDays, says) => {
    await open()
    type(days)
    choose(summaryDays)
    await press('저장')
    expect(text(ask())).toBe(says)
    await press('취소', ask())
    expect(put).not.toHaveBeenCalled()
    put.mockResolvedValueOnce({ data: {} })
    await press('저장')
    await press('줄이기', ask())
    expect(put).toHaveBeenLastCalledWith('/api/settings/retention', {
      body: { checkDays: Number(days), summaryDays },
    })
  })

  it('says when it was not saved, and saves longer without asking', async () => {
    await open()
    type('365')
    choose(1825)
    put.mockResolvedValueOnce({ error: {} })
    await press('저장')
    const alert = () => text(document.querySelector('main [role=alert]'))
    expect(alert()).toBe(
      '보관 기간을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
    put.mockResolvedValueOnce({ data: {} })
    await press('저장')
    expect(ask()).toBeNull()
    expect(alert()).toBeUndefined()
    expect(revalidatePath).toHaveBeenCalledWith('/settings/data')
    expect(
      [...document.querySelectorAll('output')].map((o) => o.textContent).join(),
    ).toContain('저장했습니다')
    // What was saved now is what the next one is shorter than.
    choose(730)
    await press('저장')
    expect(text(ask())).toContain('요약 보관 기간을 5년에서 2년으로')
  })
})

test('retentionDays takes whole days from 7 to 730', () => {
  for (const [value, days] of [
    ['7', 7],
    ['90일', 90],
    [' 730 일 ', 730],
  ] as const)
    expect(retentionDays(value)).toBe(days)
  for (const bad of ['6', '731일', '', '일', '30.5', '-7', '삼십'])
    expect(retentionDays(bad)).toBeNull()
})

test.each([
  [0, '0.1MB'],
  [419_430, '0.4MB'],
  [432 * 1024 ** 2, '432MB'],
  [1.25 * 1024 ** 3, '1.3GB'],
])('dataSize(%p) is %s', (bytes, says) => {
  expect(dataSize(bytes)).toBe(says)
})

describe('정리 결과 (42:40256)', () => {
  // 14:20 in Seoul.
  const now = new Date('2026-12-23T05:20:00Z')
  const failure = {
    at: '2026-12-23T05:00:00Z',
    nextAt: '2026-12-23T06:00:00Z',
    overdue: false,
    reason: 'noPermission' as const,
  }
  const done = {
    bytes: 412 * 1024 * 1024,
    checksDeleted: 1600,
    cleanedAt: '2026-12-23T05:00:00Z',
  }
  const size = { text: '데이터 용량 412MB', tone: 'plain' }
  test.each([
    [
      'done',
      done,
      [
        {
          text: '데이터 용량 412MB · 지난 정리 오늘 14:00 · 확인 기록 1,600건 지움',
          tone: 'plain',
        },
      ],
    ],
    [
      'nothing to delete, size not known',
      { ...done, bytes: null, checksDeleted: 0 },
      [{ text: '지난 정리 오늘 14:00 · 지울 기록 없음', tone: 'plain' }],
    ],
    [
      'failed',
      { ...done, failure },
      [
        {
          text: '오늘 14:00 정리에 실패했습니다 · 15:00에 다시 합니다 · 이유: 디스크 쓰기 권한 없음',
          tone: 'warning',
        },
        size,
      ],
    ],
    [
      'failed for a day',
      {
        ...done,
        cleanedAt: '2026-12-22T04:00:00Z',
        failure: { ...failure, overdue: true, reason: 'diskFull' as const },
      },
      [
        {
          text: '24시간 넘게 정리하지 못했습니다 · 마지막 성공 어제 13:00 · 이유: 디스크 공간 부족',
          tone: 'danger',
        },
        size,
      ],
    ],
    [
      'never done, size not known',
      {
        checksDeleted: 0,
        failure: { ...failure, overdue: true, reason: 'other' as const },
      },
      [
        {
          text: '24시간 넘게 정리하지 못했습니다 · 이유: 서버 로그를 확인해 주세요',
          tone: 'danger',
        },
      ],
    ],
  ])('%s', (_, cleanup, lines) => {
    expect(cleanupLines(cleanup, 'Asia/Seoul', now)).toEqual(lines as never)
  })

  test.each([
    [
      '2026-12-22T04:00:00Z',
      'serverDiskFull',
      '마지막 성공 어제 13:00 · 이유: 데이터베이스 서버의 디스크 공간 부족. 그대로 두면 디스크가 가득 찰 수 있습니다.',
    ],
    [
      null,
      'noConnection',
      '이유: 데이터베이스 연결 실패. 그대로 두면 디스크가 가득 찰 수 있습니다.',
    ],
  ] as const)('on the dashboard, %p %s', (cleanedAt, reason, says) => {
    expect(cleanupWarning({ cleanedAt, reason }, 'Asia/Seoul', now)).toBe(says)
  })
})
