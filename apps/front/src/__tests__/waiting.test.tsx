import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, fireEvent, render } from 'bun-test-env-dom'
import type { ReactNode } from 'react'

const post = mock()
mock.module('@/lib/api', () => ({ serverApi: async () => ({ post }) }))
// Same exports as every other next/navigation mock (Bun patches a mocked module in place).
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { LoginForm } = await import('@/components/pages/login/LoginForm')
const { SecondStepForm } =
  await import('@/components/pages/login/2fa/SecondStepForm')
const { SetupForm } = await import('@/components/pages/setup/SetupForm')
const { TwoFactorCard } =
  await import('@/components/pages/settings/security/TwoFactorCard')
const { PauseButton } =
  await import('@/components/pages/monitors/[id]/PauseButton')
const { MonitorSheet } =
  await import('@/components/pages/monitors/[id]/MonitorSheet')

const OFF = {
  enabled: false,
  enabledAt: null,
  recoveryCodesLeft: 0,
  secretLost: false,
}

/** The button by what it says, and its form or itself pressed while the server is silent. */
const SENT: [string, string, ReactNode, Record<string, string>][] = [
  [
    '로그인',
    '로그인하는 중…',
    <LoginForm key="login" />,
    { password: 'devup24-pass!', username: 'admin' },
  ],
  [
    '확인',
    '확인하는 중…',
    <SecondStepForm key="code" leftMs={60_000} recovery={false} username="a" />,
    { code: '123456' },
  ],
  [
    '로그인',
    '로그인하는 중…',
    <SecondStepForm key="recovery" leftMs={60_000} recovery username="a" />,
    { code: 'aaaa-aaaa' },
  ],
  [
    '시작하기',
    '시작하는 중…',
    <SetupForm key="setup" timezones={[{ label: 'UTC', value: 'UTC' }]} />,
    {
      password: 'devup24-pass!',
      passwordConfirm: 'devup24-pass!',
      setupCode: '12345678',
      username: 'admin',
    },
  ],
  [
    '켜기',
    '준비하는 중…',
    <TwoFactorCard key="2fa" status={OFF} timezone="UTC" username="admin" />,
    {},
  ],
  [
    '일시 정지',
    '정지하는 중…',
    <PauseButton key="p" id={4} paused={false} />,
    {},
  ],
  ['다시 켜기', '켜는 중…', <PauseButton key="r" id={4} paused />, {}],
]

beforeEach(() => {
  cleanup()
  post.mockReset()
})

describe('a button says what it waits for', () => {
  it.each(SENT)('[%s] → %s', async (label, waiting, screen, values) => {
    const { promise, resolve } = Promise.withResolvers<object>()
    post.mockReturnValue(promise)
    const { container } = render(screen)
    for (const [name, value] of Object.entries(values)) {
      const field = container.querySelector(`[name=${name}]`)
      ;(field as HTMLInputElement).value = value
    }
    const button = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === label,
    ) as HTMLButtonElement
    await act(async () => {
      if (button.type === 'submit')
        fireEvent.submit(button.form as HTMLFormElement)
      else fireEvent.click(button)
    })
    expect(post).toHaveBeenCalledTimes(1)
    expect(button.textContent).toBe(waiting)
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.disabled).toBe(true)
    await act(async () => resolve({ error: {}, isError: true }))
    expect(button.textContent).toBe(label)
    expect(button.disabled).toBe(false)
  })

  /** Each button of the components: its file, its tag with all it holds. */
  const dir = join(import.meta.dir, '../components')
  const buttons = readdirSync(dir, { encoding: 'utf8', recursive: true })
    .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
    .flatMap((file) => {
      const source = readFileSync(join(dir, file), 'utf8')
      // What the file waits with: of useTransition and useActionState, and those handed down.
      const waits = [
        ...source.matchAll(
          /const \[(\w+), \w+\] = useTransition\(|, (\w+)\] = useActionState/g,
        ),
      ].map((m) => m[1] ?? m[2])
      const wait = new RegExp(
        `\\b(${['pending', 'checking', 'connecting', 'testing', ...waits].join('|')})\\b`,
      )
      return [
        ...source.matchAll(/<(Button)\b[\s\S]*?<\/\1>/g),
        ...source.matchAll(
          /<(\w+)\b(?:(?!<[A-Z/])[\s\S])*?\bas="button"[\s\S]*?<\/\1>/g,
        ),
      ].map(([text]) => ({
        busy: text.includes('aria-busy='),
        file: file.replaceAll('\\', '/'),
        says: /중…|waiting|pauseLabel/.test(text),
        stops: wait.test(/\bdisabled=\{([^}]*)\}/.exec(text)?.[1] ?? ''),
        text,
      }))
    })

  it('every button that is aria-busy changes its words, and the other way round', () => {
    expect(buttons.length).toBeGreaterThan(100)
    expect(
      buttons
        .filter((b) => b.busy !== b.says)
        .map((b) => b.file)
        .sort(),
    ).toEqual([
      // [시험] is too narrow: 최근 발송 of its row says it.
      'pages/channels/ChannelTable.tsx',
      // It opens another screen and sends nothing of the user's.
      'pages/home/KeysButton.tsx',
    ])
  })

  it('no button is only dimmed while it is waited for', () => {
    // 취소 and the like wait for the button beside them.
    const beside = />\s*(취소|계속 점검|\{stay\})\s*<|'삭제', true, pause/
    expect(
      buttons
        .filter((b) => b.stops && !b.busy && !beside.test(b.text))
        .map((b) => `${b.file} ${b.text.replace(/\s+/g, ' ').slice(-60)}`),
    ).toEqual([])
  })
})

describe('⋯ sheet of 감시 상세', () => {
  it('stays open with 정지하는 중… until the answer, then says how it ended', async () => {
    const { promise, reject } = Promise.withResolvers<object>()
    post.mockReturnValue(promise)
    const { container } = render(
      <MonitorSheet id={4} name="결제 API" paused={false} />,
    )
    const sheet = container.querySelector('dialog') as HTMLDialogElement
    const row = (label: string) =>
      [...sheet.querySelectorAll('button')].find(
        (b) => b.textContent === label,
      ) as HTMLButtonElement
    const esc = () => {
      const event = new Event('cancel', { cancelable: true })
      fireEvent(sheet, event)
      return event.defaultPrevented
    }
    sheet.showModal()
    // The browser closes it by itself while nothing is sent.
    expect(esc()).toBe(false)
    await act(async () => {
      fireEvent.submit(row('일시 정지').form as HTMLFormElement)
    })
    expect(row('정지하는 중…').disabled).toBe(true)
    expect(row('삭제').disabled).toBe(true)
    expect(esc()).toBe(true)
    fireEvent.pointerDown(sheet)
    fireEvent.click(sheet)
    expect(sheet.open).toBe(true)
    // No connection: a failure like any other.
    await act(async () => reject(new Error('no connection')))
    expect(sheet.open).toBe(false)
    expect(container.querySelector('output')?.textContent).toBe(
      '일시 정지하지 못했습니다잠시 뒤 다시 시도해 주세요.',
    )
    expect(row('일시 정지').disabled).toBe(false)
  })

  it('gives the focus back to [일시 정지] of the heading', async () => {
    post.mockResolvedValue({ data: { closedIncidents: 0 } })
    const { container } = render(<PauseButton id={4} paused={false} />)
    const button = container.querySelector('button') as HTMLButtonElement
    button.focus()
    button.blur()
    await act(async () => {
      fireEvent.submit(button.form as HTMLFormElement)
    })
    expect(document.activeElement).toBe(button)
  })
})
