import { afterAll, beforeAll, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, screen } from 'bun-test-env-dom'

import { ActionSheet } from '../ActionSheet'
import { ListCard } from '../ListCard'
import { type RowAction, RowMenu } from '../RowMenu'
import { TableScroll } from '../TableScroll'

function actions(onTest = mock(() => {}), onDelete = mock(() => {})) {
  return [
    { icon: 'play', label: '시험', onSelect: onTest },
    { href: '/channels?edit=1', icon: 'pencil-simple', label: '수정' },
    { danger: true, icon: 'trash', label: '삭제', onSelect: onDelete },
  ] satisfies RowAction[]
}

function more() {
  return screen.getByRole('button', { name: '‘Slack’ 더 보기' })
}

describe('RowMenu', () => {
  // A 15px scroll bar on the right: inside innerWidth, outside clientWidth.
  const page = document.documentElement
  beforeAll(() => {
    Object.defineProperties(page, {
      clientHeight: { configurable: true, value: window.innerHeight },
      clientWidth: { configurable: true, value: window.innerWidth - 15 },
    })
  })
  afterAll(() => {
    Reflect.deleteProperty(page, 'clientHeight')
    Reflect.deleteProperty(page, 'clientWidth')
  })

  it('opens under ⋯, runs the picked action and gives focus back', () => {
    const onTest = mock(() => {})
    render(<RowMenu actions={actions(onTest)} label="Slack" />)
    const button = more()
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const menu = screen.getByRole('menu', { name: '‘Slack’ 메뉴' })
    expect(menu.parentElement).toBe(document.body)
    expect(menu.style.top).toBe('4px')
    expect(document.activeElement?.textContent).toBe('시험')
    fireEvent.click(screen.getByRole('menuitem', { name: '시험' }))
    expect(onTest).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  it('opens upward near the bottom of the window and moves by keys', () => {
    render(<RowMenu actions={actions()} label="Slack" />)
    const button = more()
    button.getBoundingClientRect = () =>
      DOMRect.fromRect({
        height: 44,
        width: 44,
        x: window.innerWidth - 64,
        y: window.innerHeight - 50,
      })
    fireEvent.keyDown(button, { key: 'Enter' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(button, { key: 'ArrowUp' })
    const menu = screen.getByRole('menu')
    expect(menu.style.bottom).toBe('54px')
    // The button ends 20 from innerWidth: 5 from the scroll bar.
    expect(menu.style.right).toBe('5px')
    expect(document.activeElement?.textContent).toBe('삭제')
    const keys: [string, string][] = [
      ['ArrowDown', '시험'],
      ['ArrowUp', '삭제'],
      ['Home', '시험'],
      ['End', '삭제'],
      ['x', '삭제'],
    ]
    for (const [key, focused] of keys) {
      fireEvent.keyDown(menu, { key })
      expect(document.activeElement?.textContent).toBe(focused)
    }
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
    fireEvent.keyDown(button, { key: 'ArrowDown' })
    expect(document.activeElement?.textContent).toBe('시험')
    fireEvent.keyDown(menu, { key: 'Tab' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('closes on a press elsewhere, a scroll, a resize, ⋯ again or a link', () => {
    render(<RowMenu actions={actions()} label="Slack" />)
    const button = more()
    const isOpen = () => button.getAttribute('aria-expanded') === 'true'
    fireEvent.click(button)
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: '삭제' }))
    expect(isOpen()).toBe(true)
    fireEvent.pointerDown(button)
    expect(isOpen()).toBe(true)
    fireEvent.pointerDown(document.body)
    expect(isOpen()).toBe(false)
    fireEvent.click(button)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(isOpen()).toBe(false)
    fireEvent.click(button)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(isOpen()).toBe(false)
    fireEvent.click(button)
    fireEvent.click(button)
    expect(isOpen()).toBe(false)
    fireEvent.click(button)
    const link = screen.getByRole('menuitem', { name: '수정' })
    expect(link.getAttribute('href')).toBe('/channels?edit=1')
    fireEvent.click(link)
    expect(isOpen()).toBe(false)
  })
})

describe('ActionSheet and ListCard (under 768)', () => {
  it('opens the card actions from the bottom and closes outside or on a link', () => {
    const onDelete = mock(() => {})
    const { container } = render(
      <ListCard
        facts={[['서비스', '3개']]}
        menu={
          <ActionSheet actions={actions(undefined, onDelete)} label="Slack" />
        }
        sub="Slack"
        title="Slack"
      />,
    )
    const sheet = container.querySelector('dialog') as HTMLDialogElement
    fireEvent.click(more())
    expect(sheet.open).toBe(true)
    fireEvent.click(screen.getByText('수정'))
    expect(sheet.open).toBe(false)
    fireEvent.click(more())
    fireEvent.click(sheet.querySelector('div') as HTMLElement)
    expect(sheet.open).toBe(true)
    fireEvent.click(sheet)
    expect(sheet.open).toBe(false)
    fireEvent.click(more())
    fireEvent.click(screen.getByText('삭제'))
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(sheet.open).toBe(false)
  })

  it('makes the whole card one link when it opens a screen', () => {
    const { container } = render(
      <ListCard href="/incidents/3" note="시간 초과 10초" title="결제 API" />,
    )
    const link = container.querySelector('a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/incidents/3')
    expect(link.textContent).toBe('결제 API시간 초과 10초')
  })
})

describe('TableScroll', () => {
  it('keeps the last column on the right when asked', () => {
    const { container } = render(
      <TableScroll end>
        <table>
          <tbody>
            <tr>
              <td>이름</td>
              <td>⋯</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    )
    const scroller = container.querySelector('[data-table-scroll]')
    expect(scroller?.hasAttribute('data-sticky-end')).toBe(true)
  })
})
