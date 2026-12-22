import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

const post = mock()
const get = mock()
const forwardSessionCookie = mock(async () => true)
const redirect = mock((url: string) => {
  throw new Error(`redirect:${url}`)
})

mock.module('@/lib/api', () => ({ serverApi: async () => ({ get, post }) }))
mock.module('@/lib/session', () => ({ forwardSessionCookie }))
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect,
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { setupAction } = await import('@/actions/setup')
const { initialSetupState } = await import('@/actions/setup-state')
const { timezoneOptions } = await import('@/lib/timezone-options')
const { SetupForm } = await import('@/components/pages/setup/SetupForm')
const { default: SetupPage } = await import('@/app/setup/page')
const { remainingMinutes } = await import('@/lib/lock')

function form(values: Record<string, string>): FormData {
  const data = new FormData()
  for (const [k, v] of Object.entries(values)) data.set(k, v)
  return data
}

const valid = {
  password: 'devup24-pass!',
  passwordConfirm: 'devup24-pass!',
  setupCode: '12345678',
  timezone: 'Asia/Seoul',
  username: 'admin',
}

beforeEach(() => {
  post.mockReset()
  get.mockReset()
  redirect.mockClear()
  forwardSessionCookie.mockClear()
})

describe('setupAction', () => {
  it('checks every field before calling the API', async () => {
    const state = await setupAction(
      initialSetupState,
      form({
        password: 'short',
        passwordConfirm: 'other',
        setupCode: '12',
        username: 'a.b',
      }),
    )
    expect(state.errors).toEqual({
      password: '아이디와 다르게 10자 이상 입력해 주세요',
      passwordConfirm: '위 비밀번호와 다릅니다',
      setupCode: '코드가 맞지 않습니다',
      username: '영문·숫자 4~20자로 입력해 주세요',
    })
    expect(state.values).toEqual({
      setupCode: '12',
      timezone: 'Asia/Seoul',
      username: 'a.b',
    })
    expect(post).not.toHaveBeenCalled()
  })

  it('rejects a password equal to the username', async () => {
    const state = await setupAction(
      initialSetupState,
      form({
        ...valid,
        password: 'Admin12345',
        passwordConfirm: 'Admin12345',
        username: 'admin12345',
      }),
    )
    expect(state.errors).toEqual({
      password: '아이디와 다르게 10자 이상 입력해 주세요',
    })
  })

  it('shows setup code errors on the code field', async () => {
    post.mockResolvedValue({
      error: { code: 'wrong_setup_code', message: '설정 코드가 맞지 않습니다' },
      isError: true,
    })
    const state = await setupAction(initialSetupState, form(valid))
    expect(post).toHaveBeenCalledWith('/api/setup', {
      body: {
        language: 'ko',
        password: 'devup24-pass!',
        setupCode: '12345678',
        timezone: 'Asia/Seoul',
        username: 'admin',
      },
    })
    expect(state.errors).toEqual({ setupCode: '설정 코드가 맞지 않습니다' })
  })

  it('sends a locked install to the lock screen', async () => {
    post.mockResolvedValue({ error: { code: 'setup_locked' }, isError: true })
    await expect(setupAction(initialSetupState, form(valid))).rejects.toThrow(
      'redirect:/setup',
    )
  })

  it('shows other API errors on the form', async () => {
    post.mockResolvedValue({ error: { code: 'already_set_up' }, isError: true })
    const state = await setupAction(initialSetupState, form(valid))
    expect(state.errors).toEqual({ form: '설정을 마치지 못했습니다' })
  })

  it('signs in and goes to the dashboard', async () => {
    const response = new Response(null)
    post.mockResolvedValue({ isError: false, response })
    await expect(
      setupAction(initialSetupState, new FormData()),
    ).resolves.toEqual(expect.objectContaining({ errors: expect.any(Object) }))
    await expect(setupAction(initialSetupState, form(valid))).rejects.toThrow(
      'redirect:/',
    )
    expect(forwardSessionCookie).toHaveBeenCalledWith(response)
  })
})

describe('lock screen helpers', () => {
  it('rounds the remaining time up to whole minutes', () => {
    const now = Date.parse('2026-12-21T03:00:00Z')
    expect(remainingMinutes('2026-12-21T03:09:01Z', now)).toBe(10)
    expect(remainingMinutes('2026-12-21T03:09:00Z', now)).toBe(9)
    expect(remainingMinutes('2026-12-21T02:59:00Z', now)).toBe(1)
  })
})

describe('timezoneOptions', () => {
  it('labels zones with their short name', () => {
    const options = timezoneOptions(new Date('2026-01-01T00:00:00Z'))
    expect(options.find((o) => o.value === 'Asia/Seoul')?.label).toBe(
      'Asia/Seoul (GMT+9)',
    )
    expect(options.length).toBeGreaterThan(100)
    expect(options.find((o) => o.value === 'UTC')?.label).toBe('UTC (GMT)')
  })

  it('uses the offset in force on the given date', () => {
    const winter = timezoneOptions(new Date('2026-01-15T12:00:00Z'))
    const summer = timezoneOptions(new Date('2026-07-15T12:00:00Z'))
    const ny = (list: { value: string; label: string }[]) =>
      list.find((o) => o.value === 'America/New_York')?.label
    expect(ny(winter)).toBe('America/New_York (GMT-5)')
    expect(ny(summer)).toBe('America/New_York (GMT-4)')
  })
})

describe('SetupForm', () => {
  it('renders the SCR-01 fields', () => {
    const { container } = render(
      <SetupForm
        timezones={[{ label: 'Asia/Seoul (GMT+9)', value: 'Asia/Seoul' }]}
      />,
    )
    for (const id of ['setupCode', 'username', 'password', 'passwordConfirm']) {
      expect(container.querySelector(`#${id}`)?.hasAttribute('required')).toBe(
        true,
      )
    }
    expect(container.querySelector('#timezone')?.textContent).toBe(
      'Asia/Seoul (GMT+9)',
    )
    expect(container.querySelector('button[type=submit]')?.textContent).toBe(
      '시작하기',
    )
    expect(container).toMatchSnapshot()
  })

  it('shows errors and keeps typed values', () => {
    const { container } = render(
      <SetupForm
        initialState={{
          errors: { form: '설정을 마치지 못했습니다', username: '아이디 오류' },
          values: { setupCode: '1234', timezone: 'UTC', username: 'a.b' },
        }}
        timezones={[{ label: 'UTC (UTC)', value: 'UTC' }]}
      />,
    )
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      '설정을 마치지 못했습니다',
    )
    expect(container.querySelector('#username-message')?.textContent).toBe(
      '아이디 오류',
    )
    expect(container.querySelector<HTMLInputElement>('#setupCode')?.value).toBe(
      '1234',
    )
    // Editing the field clears its error (D2 Text Field); others stay until edited.
    fireEvent.input(container.querySelector('#username') as HTMLInputElement)
    expect(container.querySelector('#username-message')).toBeNull()
    expect(
      container.querySelector('#username')?.hasAttribute('aria-invalid'),
    ).toBe(false)
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      '설정을 마치지 못했습니다',
    )
    fireEvent.input(container.querySelector('#setupCode') as HTMLInputElement)
    fireEvent.input(container.querySelector('#username') as HTMLInputElement)
  })
})

describe('SetupPage', () => {
  it('sends finished installs to the login page', async () => {
    get.mockResolvedValue({ data: { needsSetup: false } })
    await expect(SetupPage()).rejects.toThrow('redirect:/login')
  })

  it('shows the SCR-01-3 lock screen while locked', async () => {
    get.mockResolvedValue({
      data: {
        lockedUntil: new Date(Date.now() + 9 * 60_000 - 1000).toISOString(),
        needsSetup: true,
        setupCodeCommand: 'devup24 setup-code',
      },
    })
    const { container } = render(await SetupPage())
    expect(container.querySelector('h1')?.textContent).toBe(
      '잠시 후 다시 시도해 주세요',
    )
    expect(container.textContent).toContain('9분')
    expect(container.querySelector('code')?.textContent).toBe(
      'devup24 setup-code',
    )
    expect(container.querySelector('form')).toBeNull()
    expect(container.textContent).toContain(
      '코드를 찾을 수 없으면 서버에서 아래 명령으로 새 코드를 만들 수 있습니다.',
    )
  })

  it('says where to type the command on a Windows install (검수 00:16)', async () => {
    get.mockResolvedValue({
      data: {
        adminShell: '관리자 권한 명령 프롬프트',
        lockedUntil: new Date(Date.now() + 9 * 60_000).toISOString(),
        needsSetup: true,
        setupCodeCommand: 'devup24 setup-code',
      },
    })
    const { container } = render(await SetupPage())
    expect(container.textContent).toContain(
      '코드를 찾을 수 없으면 관리자 권한 명령 프롬프트에서 아래 명령으로 새 코드를 만들 수 있습니다.',
    )
    expect(container.querySelector('code')?.textContent).toBe(
      'devup24 setup-code',
    )
  })

  it('tells a Windows install to get the code from the command (명세 11:1003)', async () => {
    get.mockResolvedValue({
      data: {
        adminShell: '관리자 권한 명령 프롬프트',
        needsSetup: true,
        setupCodeCommand: 'devup24 setup-code',
      },
    })
    const { container } = render(await SetupPage())
    expect(container.querySelector('#setupCode-message')?.textContent).toBe(
      '관리자 권한 명령 프롬프트에서 devup24 setup-code를 실행하면 나오는 8자리 코드입니다.',
    )
    expect(container.textContent).not.toContain('로그')
  })

  it('renders the setup card', async () => {
    get.mockResolvedValue({ data: { needsSetup: true } })
    const { container } = render(await SetupPage())
    expect(container.querySelector('h1')?.textContent).toBe('처음 설정')
    // Docker and Linux: the code is in the log.
    expect(container.querySelector('#setupCode-message')?.textContent).toBe(
      '서버를 처음 켤 때 실행 기록(로그)에 한 번 찍히는 8자리 코드입니다.',
    )
    expect(container.querySelector('footer')?.textContent).toContain('오픈소스')
  })
})
