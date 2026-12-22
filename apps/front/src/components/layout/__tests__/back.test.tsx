import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

import { Link } from '@/components/common/Link'
import { ListMemory } from '@/components/pages/home/ListMemory'

import { BackToList } from '../BackToList'
import { FROM_LIST } from '../list-memory'

afterEach(() => sessionStorage.clear())

describe('back to the list where it was (와이어 1:8433)', () => {
  it('notes a monitor opened from the dashboard list', () => {
    sessionStorage.setItem(FROM_LIST, '1')
    const { container, unmount } = render(
      <>
        <ListMemory />
        <Link href="/monitors/4">
          <span>데브파이브 홈페이지</span>
        </Link>
        <Link href="/incidents">장애 이력</Link>
      </>,
    )
    // Landing on the dashboard starts afresh.
    expect(sessionStorage.getItem(FROM_LIST)).toBeNull()
    const [monitor, other] = container.querySelectorAll('a')
    other.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(other)
    expect(sessionStorage.getItem(FROM_LIST)).toBeNull()
    monitor.addEventListener('click', (e) => e.preventDefault())
    // A press on the row's text inside the link counts too.
    fireEvent.click(monitor.querySelector('span') as HTMLElement)
    expect(sessionStorage.getItem(FROM_LIST)).toBe('1')
    unmount()
    sessionStorage.clear()
    fireEvent.click(document.body)
    expect(sessionStorage.getItem(FROM_LIST)).toBeNull()
  })

  it('goes back in history when opened from the list, else follows the link', () => {
    const back = spyOn(window.history, 'back').mockImplementation(() => {})
    const { container } = render(
      <BackToList>
        <Link href="/">대시보드</Link>
      </BackToList>,
    )
    const link = container.querySelector('a') as HTMLAnchorElement
    const followed = fireEvent.click(link)
    expect(followed).toBe(true)
    expect(back).not.toHaveBeenCalled()
    sessionStorage.setItem(FROM_LIST, '1')
    expect(fireEvent.click(link)).toBe(false)
    expect(back).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(FROM_LIST)).toBeNull()
    back.mockRestore()
  })
})
