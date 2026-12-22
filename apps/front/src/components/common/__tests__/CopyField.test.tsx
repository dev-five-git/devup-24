import { afterEach, describe, expect, it, mock } from 'bun:test'
import { render } from 'bun-test-env-dom'
import { act } from 'react'

import { CopyField } from '../CopyField'
import { COPIED_MS, copyShortcut } from '../useCopy'

function clipboard(writeText: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })
}

function button(container: HTMLElement) {
  return container.querySelector('button') as HTMLButtonElement
}

afterEach(() => {
  window.getSelection()?.removeAllRanges()
})

describe('copyShortcut', () => {
  it('shows one shortcut for the device', () => {
    expect(copyShortcut('MacIntel')).toBe('⌘+C')
    expect(copyShortcut('iPhone')).toBe('⌘+C')
    expect(copyShortcut('Win32')).toBe('Ctrl+C')
    expect(copyShortcut('Linux x86_64')).toBe('Ctrl+C')
  })
})

describe('CopyField', () => {
  it('shows the command with a copy button (Default)', () => {
    const { container } = render(<CopyField command="devup24 setup-code" />)
    expect(container.querySelector('code')?.textContent).toBe(
      'devup24 setup-code',
    )
    expect(button(container).textContent).toBe('복사')
    expect(container.querySelector('[role=alert]')).toBeNull()
    expect(container).toMatchSnapshot()
  })

  it('copies, says 복사됨 and returns to 복사 (Copied)', async () => {
    const writeText = mock(async () => undefined)
    clipboard(writeText)
    const { container } = render(<CopyField command="devup24 setup-code" />)
    await act(async () => button(container).click())
    expect(writeText).toHaveBeenCalledWith('devup24 setup-code')
    expect(button(container).textContent).toBe('복사됨')
    expect(container.querySelector('[aria-live]')?.textContent).toBe(
      '복사했습니다',
    )
    expect(container).toMatchSnapshot()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, COPIED_MS + 50))
    })
    expect(button(container).textContent).toBe('복사')
  })

  it('selects the command and explains Ctrl+C when copying fails (Failed)', async () => {
    clipboard(async () => {
      throw new Error('denied')
    })
    const { container } = render(<CopyField command="devup24 setup-code" />)
    await act(async () => button(container).click())
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      `복사하지 못했습니다. 선택된 명령을 ${copyShortcut(navigator.platform || navigator.userAgent)}로 복사해 주세요.`,
    )
    expect(window.getSelection()?.toString()).toBe('devup24 setup-code')
    expect(container).toMatchSnapshot()
  })
})
