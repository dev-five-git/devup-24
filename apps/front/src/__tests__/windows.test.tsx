import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, fireEvent, render } from 'bun-test-env-dom'
import { createRef, type ReactNode } from 'react'

const post = mock()
const put = mock()
const remove = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: remove, post, put }),
}))
// Same exports as every other next/navigation mock (Bun patches a mocked module in place).
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => undefined }),
}))

const { ActionSheet } = await import('@/components/common/ActionSheet')
const { ConfirmDialog } = await import('@/components/common/ConfirmDialog')
const { Modal } = await import('@/components/common/Modal')
const { CustomerSheet } = await import('@/components/customers/CustomerSheet')
const { MobileMenu } = await import('@/components/layout/MobileMenu')
const { PasswordDialog } = await import('@/components/layout/PasswordDialog')
const { CommandHelp } = await import('@/components/login/CommandHelp')
const { ProbeDetails } = await import('@/components/pages/home/ProbeDetails')
const { DeleteMonitor } =
  await import('@/components/pages/monitors/[id]/DeleteMonitor')
const { MonitorSheet } =
  await import('@/components/pages/monitors/[id]/MonitorSheet')
const { AskWindow } = await import('@/components/pages/maintenances/AskWindow')
const { PasswordFields } =
  await import('@/components/pages/settings/security/PasswordFields')
const { RotateToken } =
  await import('@/components/pages/monitors/[id]/RotateToken')

const onClose = mock(() => {})
const onAnswer = mock((_yes: boolean) => {})
const impact = { checks: 1, incidents: 0, statusPages: 0 }

/** Every file with a dialog of its own, and how to draw it. A new one belongs here. */
const WINDOWS: Record<string, ReactNode> = {
  'common/ActionSheet.tsx': <ActionSheet actions={[]} label="Slack" />,
  'common/ConfirmDialog.tsx': (
    <ConfirmDialog
      body="본문"
      cancelLabel="취소"
      confirmLabel="삭제"
      onAnswer={onAnswer}
      title="지울까요?"
    />
  ),
  'common/Modal.tsx': (
    <Modal onClose={onClose} open title="창" titleId="window-title">
      <input name="note" />
    </Modal>
  ),
  'customers/CustomerSheet.tsx': (
    <CustomerSheet current={null} customers={[]} />
  ),
  'layout/MobileMenu.tsx': (
    <MobileMenu>
      <nav>메뉴</nav>
    </MobileMenu>
  ),
  'layout/PasswordDialog.tsx': (
    <PasswordDialog
      ref={createRef()}
      onClosed={() => {}}
      onDone={() => {}}
      titleId="password-title"
    />
  ),
  'login/CommandDialog.tsx': (
    <CommandHelp
      command="devup24 reset-password"
      label="비밀번호를 잊었나요?"
      text="설명"
      title="비밀번호를 잊었나요?"
    />
  ),
  'pages/home/ProbeDetails.tsx': <ProbeDetails rows={[]} />,
  'pages/monitors/[id]/DeleteMonitor.tsx': (
    <DeleteMonitor id={4} impact={impact} name="결제 API" />
  ),
  'pages/monitors/[id]/MonitorSheet.tsx': (
    <MonitorSheet id={4} name="결제 API" paused={false} />
  ),
  'pages/monitors/[id]/RotateToken.tsx': <RotateToken id={8} />,
}

const named = (dialog: Element, label: string) =>
  [...dialog.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent) === label,
  ) as HTMLButtonElement

const INSIDE = { clientX: 110, clientY: 110 }
const OUTSIDE = { clientX: 20, clientY: 20 }

/** Draws it, opens it, and gives it a place on the page: 100 to 400 across, 100 to 300 down. */
function opened(window: ReactNode): HTMLDialogElement {
  const { container } = render(window)
  const dialog = container.querySelector('dialog') as HTMLDialogElement
  if (!dialog.open) dialog.showModal()
  dialog.getBoundingClientRect = () => new DOMRect(100, 100, 300, 200)
  return dialog
}

async function press(
  from: [Element, typeof INSIDE],
  to: [Element, typeof INSIDE] = from,
) {
  await act(async () => {
    fireEvent.pointerDown(...from)
    fireEvent.click(...to)
  })
}

beforeEach(() => {
  cleanup()
  onClose.mockClear()
  onAnswer.mockClear()
  post.mockReset()
  put.mockReset()
  remove.mockReset()
})

describe('a press on the dimmed page closes every window', () => {
  it('knows every window there is', () => {
    const dir = join(import.meta.dir, '../components')
    const files = readdirSync(join(dir, '..'), {
      encoding: 'utf8',
      recursive: true,
    })
      .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
      .filter((file) =>
        /as="dialog"|<dialog/.test(readFileSync(join(dir, '..', file), 'utf8')),
      )
      .map((file) => file.replaceAll('\\', '/').replace('components/', ''))
    expect(files.sort()).toEqual(Object.keys(WINDOWS).sort())
  })

  it.each(Object.keys(WINDOWS))('%s', async (file) => {
    const dialog = opened(WINDOWS[file])
    const panel = dialog.firstElementChild as HTMLElement
    expect(dialog.open).toBe(true)
    await press([panel, INSIDE])
    expect(dialog.open).toBe(true)
    // Text selected up to past the edge: the browser clicks the dialog, where both ends meet.
    await press([panel, INSIDE], [dialog, OUTSIDE])
    expect(dialog.open).toBe(true)
    // Its own padding is the dialog too. A sheet's dialog has none: it is the dimmed page.
    if (dialog.dataset.motion !== 'sheet') {
      await press([dialog, INSIDE])
      expect(dialog.open).toBe(true)
      await press([dialog, OUTSIDE], [dialog, INSIDE])
      expect(dialog.open).toBe(true)
    }
    await press([dialog, OUTSIDE])
    expect(dialog.open).toBe(false)
  })

  it('takes it for the answer that stays', async () => {
    await press([opened(WINDOWS['common/ConfirmDialog.tsx']), OUTSIDE])
    expect(onAnswer.mock.calls).toEqual([[false]])
  })
})

describe('a window under the PC breakpoint', () => {
  it('has no button lower than 44 (명세 139:10665)', () => {
    const dir = join(import.meta.dir, '../components')
    const files = readdirSync(dir, { encoding: 'utf8', recursive: true })
      .filter((f) => f.endsWith('.tsx') && !f.includes('__tests__'))
      .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8') }))
    // What stands in a window, in its own file or in one it draws.
    const windows = files.flatMap(({ file, text }) => {
      const from = text.search(/<Modal\b|as="dialog"/)
      return from < 0 ? [] : [{ file, text: text.slice(from) }]
    })
    const drawn = files.filter(({ file }) => {
      const name = file.split('/').at(-1)?.replace('.tsx', '')
      return (
        name !== 'Button' &&
        windows.every((w) => w.file !== file) &&
        windows.some((w) => new RegExp(`<${name}\\b`).test(w.text))
      )
    })
    const buttons = [...windows, ...drawn].flatMap(({ file, text }) =>
      [...text.matchAll(/<Button\b[\s\S]*?<\/Button>/g)].map(([button]) => ({
        button,
        file,
      })),
    )
    expect(buttons.length).toBeGreaterThan(50)
    // stacked and wide alone go back to 40 before the PC breakpoint.
    expect(
      buttons
        .filter((b) => !/\s(touch|tall)\b/.test(b.button))
        .map((b) => `${b.file} ${b.button.replace(/\s+/g, ' ').slice(-60)}`),
    ).toEqual([])
  })
})

describe('what is sent says so, and how it ended', () => {
  it('every window that sends is told so: nothing closes it, and ✕ and 취소 are dim', () => {
    const dir = join(import.meta.dir, '../components')
    const without = readdirSync(dir, { encoding: 'utf8', recursive: true })
      .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
      .filter((file) => {
        const text = readFileSync(join(dir, file), 'utf8')
        // The form of these two is in PasswordFields and TurnOnWindow, which use useAnswer.
        const inside = /<(PasswordFields|TurnOnWindow)\b/.test(text)
        const modal = /<Modal\b/.test(text) && !inside
        // A sheet has neither ✕ nor 취소.
        const own =
          text.includes('as="dialog"') && !text.includes('data-motion="sheet"')
        if (!/\b(pending|saving)\b/.test(text)) return false
        if (!modal && !own && !text.includes('useAnswer(')) return false
        return !(
          /aria-busy=\{(pending|saving)\}/.test(text) &&
          (!modal || /sending=\{(pending|saving)\}/.test(text)) &&
          (!own || /<WindowClose\s+disabled=\{pending\}/.test(text)) &&
          /disabled=\{(pending|saving)\}[^>]*>\s*(취소|\{stay\})/.test(text)
        )
      })
    expect(without).toEqual([])
  })

  it('stays in every way while the answer is sent, 취소 too', async () => {
    const ask = (pending: boolean) => (
      <AskWindow
        body="본문"
        go="점검 끝내기"
        name="정기 점검"
        onGo={() => {}}
        onStay={onClose}
        open
        pending={pending}
        stay="계속 점검"
        title="끝낼까요?"
        waiting="끝내는 중…"
        when="오늘"
      />
    )
    const stay = (dialog: Element) =>
      dialog.querySelector('button[name=stay]') as HTMLButtonElement
    const sending = opened(ask(true))
    await press([sending, OUTSIDE])
    expect(named(sending, '닫기').disabled).toBe(true)
    expect(stay(sending).disabled).toBe(true)
    await press([stay(sending), INSIDE])
    expect(onClose).not.toHaveBeenCalled()
    cleanup()
    const still = opened(ask(false))
    expect(named(still, '닫기').disabled).toBe(false)
    await press([stay(still), INSIDE])
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  const failures: [string, string, () => void][] = [
    [
      'pages/monitors/[id]/DeleteMonitor.tsx',
      '삭제하지 못했습니다잠시 뒤 다시 시도해 주세요.',
      () => remove.mockResolvedValueOnce({ isError: true }),
    ],
    [
      'pages/monitors/[id]/DeleteMonitor.tsx',
      '삭제하지 못했습니다잠시 뒤 다시 시도해 주세요.',
      () => remove.mockRejectedValueOnce(new Error('no connection')),
    ],
    [
      'pages/monitors/[id]/RotateToken.tsx',
      '새 신호 주소를 만들지 못했습니다잠시 뒤 다시 시도해 주세요.',
      () => post.mockResolvedValueOnce({ isError: true }),
    ],
    [
      'pages/monitors/[id]/RotateToken.tsx',
      '새 신호 주소를 만들지 못했습니다잠시 뒤 다시 시도해 주세요.',
      () => post.mockRejectedValueOnce(new Error('no connection')),
    ],
  ]
  it.each(failures)('%s: %s', async (file, text, fail) => {
    fail()
    const dialog = opened(WINDOWS[file])
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    expect(dialog.open).toBe(false)
    const told = () => document.querySelector('output')?.textContent
    expect(told()).toBe(text)
    await act(async () => {
      fireEvent.click(
        document.querySelector('output button') as HTMLButtonElement,
      )
    })
    expect(told()).toBe('')
  })
})

describe('what was typed is asked about first', () => {
  const question = () =>
    document.querySelector<HTMLDialogElement>('dialog[role=alertdialog]')
  const answer = (label: string) =>
    act(async () => {
      const buttons = [...(question()?.querySelectorAll('button') ?? [])]
      fireEvent.click(
        buttons.find((b) => b.textContent === label) as HTMLButtonElement,
      )
    })
  const esc = (dialog: Element | null) =>
    act(async () => {
      if (dialog) fireEvent(dialog, new Event('cancel', { cancelable: true }))
    })

  it('비밀번호 바꾸기: in each of the four ways', async () => {
    const dialog = opened(WINDOWS['layout/PasswordDialog.tsx'])
    const field = dialog.querySelector('input') as HTMLInputElement
    field.value = 'devup24-pass!'
    const ways = [
      () => press([dialog, OUTSIDE]),
      () => esc(dialog),
      () => press([named(dialog, '닫기'), INSIDE]),
      () => press([named(dialog, '취소'), INSIDE]),
    ]
    for (const way of ways) {
      await way()
      expect(question()?.textContent).toContain('저장하지 않고 닫을까요?')
      await answer('계속 입력')
      expect(question()).toBeNull()
      expect(dialog.open).toBe(true)
      expect(field.value).toBe('devup24-pass!')
    }
    await press([dialog, OUTSIDE])
    await answer('닫기')
    expect(dialog.open).toBe(false)
    expect(field.value).toBe('')
    dialog.showModal()
    await esc(dialog)
    expect(question()).toBeNull()
    expect(dialog.open).toBe(false)
  })

  it('비밀번호 바꾸기: stays while the change is sent', async () => {
    const { promise, resolve } = Promise.withResolvers<object>()
    put.mockReturnValue(promise)
    const dialog = opened(WINDOWS['layout/PasswordDialog.tsx'])
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    expect(put).toHaveBeenCalledTimes(1)
    const change = dialog.querySelector('[type=submit]') as HTMLButtonElement
    expect(change.textContent).toBe('바꾸는 중…')
    expect(change.getAttribute('aria-busy')).toBe('true')
    expect(change.disabled).toBe(true)
    await press([dialog, OUTSIDE])
    await esc(dialog)
    expect(dialog.open).toBe(true)
    await act(async () =>
      resolve({
        error: {
          code: 'wrong_password',
          message: '지금 비밀번호가 맞지 않습니다',
        },
        isError: true,
        response: { status: 401 },
      }),
    )
    expect(dialog.textContent).toContain('지금 비밀번호가 맞지 않습니다')
    expect(change.textContent).toBe('바꾸기')
    expect(change.getAttribute('aria-busy')).toBe('false')
    await press([dialog, OUTSIDE])
    expect(dialog.open).toBe(false)
  })

  it('감시 대상 삭제: closes with the name typed, not while it is sent', async () => {
    const { promise, resolve } = Promise.withResolvers<object>()
    remove.mockReturnValue(promise)
    const dialog = opened(WINDOWS['pages/monitors/[id]/DeleteMonitor.tsx'])
    fireEvent.change(
      dialog.querySelector('input[name=confirmName]') as HTMLInputElement,
      { target: { value: '결제' } },
    )
    await esc(dialog)
    expect(dialog.open).toBe(false)
    dialog.showModal()
    fireEvent.change(
      dialog.querySelector('input[name=confirmName]') as HTMLInputElement,
      { target: { value: '결제 API' } },
    )
    const button = dialog.querySelector('[type=submit]') as HTMLButtonElement
    expect(button.textContent).toBe('삭제')
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    expect(button.textContent).toBe('삭제하는 중…')
    expect(button.getAttribute('aria-busy')).toBe('true')
    // Not pressed twice.
    expect(button.disabled).toBe(true)
    await press([dialog, OUTSIDE])
    await esc(dialog)
    expect(named(dialog, '취소').disabled).toBe(true)
    expect(named(dialog, '닫기').disabled).toBe(true)
    expect(dialog.open).toBe(true)
    // Deleted, on the way to the dashboard, and brought back by Back.
    await act(async () => resolve({ isError: false }))
    await press([dialog, OUTSIDE])
    expect(dialog.open).toBe(true)
    await act(async () => {
      window.dispatchEvent(new Event('pageshow'))
    })
    await press([dialog, OUTSIDE])
    expect(dialog.open).toBe(false)
  })

  it('the common window: asks, and stays while it is sent', async () => {
    const { promise, resolve } = Promise.withResolvers<null>()
    const dialog = opened(
      <Modal dirty onClose={onClose} open title="창" titleId="window-title">
        <PasswordFields
          onCancel={() => {}}
          says="설명"
          send={() => promise}
          submit="끄기"
          waiting="끄는 중…"
        />
      </Modal>,
    )
    const field = dialog.querySelector('input') as HTMLInputElement
    field.value = 'devup24-pass!'
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    expect(named(dialog, '닫기').disabled).toBe(true)
    expect(named(dialog, '취소').disabled).toBe(true)
    await press([dialog, OUTSIDE])
    await esc(dialog)
    expect(question()).toBeNull()
    await act(async () => resolve(null))
    expect(named(dialog, '닫기').disabled).toBe(false)
    await press([dialog, OUTSIDE])
    expect(question()).not.toBeNull()
    // Esc on the question answers it, and does not ask again.
    await esc(question())
    expect(question()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    await press([dialog, OUTSIDE])
    await answer('닫기')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('신호 주소 다시 만들기', () => {
  it('stays with 만드는 중… until the answer, then says it is made', async () => {
    const { promise, resolve } = Promise.withResolvers<object>()
    post.mockReturnValue(promise)
    const dialog = opened(WINDOWS['pages/monitors/[id]/RotateToken.tsx'])
    const make = dialog.querySelector('[type=submit]') as HTMLButtonElement
    expect(make.textContent).toBe('다시 만들기')
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    expect(make.textContent).toBe('만드는 중…')
    expect(make.getAttribute('aria-busy')).toBe('true')
    expect(make.disabled).toBe(true)
    expect(named(dialog, '닫기').disabled).toBe(true)
    expect(named(dialog, '취소').disabled).toBe(true)
    await press([dialog, OUTSIDE])
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(dialog.open).toBe(true)
    await act(async () => resolve({ isError: false }))
    expect(dialog.open).toBe(false)
    expect(document.querySelector('output')?.textContent).toBe(
      '새 신호 주소를 만들었습니다',
    )
    // Esc, when nothing is sent.
    dialog.showModal()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(dialog.open).toBe(false)
  })
})
