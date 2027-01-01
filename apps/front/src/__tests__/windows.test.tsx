import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, fireEvent, render } from 'bun-test-env-dom'
import { createRef, type ReactNode } from 'react'

const put = mock()
const remove = mock()
mock.module('@/lib/api', () => ({
  serverApi: async () => ({ delete: remove, put }),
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
  const named = (dialog: Element, label: string) =>
    [...dialog.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent) === label,
    ) as HTMLButtonElement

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
    await act(async () => {
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    })
    await press([dialog, OUTSIDE])
    await esc(dialog)
    expect(dialog.open).toBe(true)
    // Deleted, on the way to the dashboard, and brought back by Back.
    await act(async () => resolve({}))
    await press([dialog, OUTSIDE])
    expect(dialog.open).toBe(true)
    await act(async () => {
      window.dispatchEvent(new Event('pageshow'))
    })
    await press([dialog, OUTSIDE])
    expect(dialog.open).toBe(false)
  })

  it('the common window: asks, and stays while a button in it is busy', async () => {
    const dialog = opened(
      <Modal dirty onClose={onClose} open title="창" titleId="window-title">
        <button type="button">저장</button>
      </Modal>,
    )
    const save = dialog.querySelector('button:not([aria-label])') as Element
    save.setAttribute('aria-busy', 'true')
    await press([dialog, OUTSIDE])
    await esc(dialog)
    expect(question()).toBeNull()
    save.setAttribute('aria-busy', 'false')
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
