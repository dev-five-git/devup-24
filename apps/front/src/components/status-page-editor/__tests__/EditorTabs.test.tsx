import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, render } from 'bun-test-env-dom'

const { EditorTabs } = await import('../EditorTabs')

afterEach(cleanup)

const focused = () => document.activeElement?.textContent
const settled = () => new Promise((done) => setTimeout(done, 1))

describe('EditorTabs (검수 17:36)', () => {
  it.each([
    ['content', 'notices', '장애 공지'],
    ['notices', 'visibility', '공개 설정'],
    ['visibility', 'static', '정적 내보내기'],
    ['static', 'content', '내용'],
  ] as const)('from %s to %s the focus goes along', (from, to, label) => {
    const { rerender, container } = render(
      <EditorTabs key={from} current={from} id={1} />,
    )
    expect(document.activeElement).toBe(document.body)
    rerender(<EditorTabs key={to} current={to} id={1} />)
    expect(focused()).toBe(label)
    expect(
      [...container.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual([
      '/status-pages/1',
      '/status-pages/1/notices',
      '/status-pages/1/visibility',
      '/status-pages/1/static',
    ])
  })

  it('goes along under a base path too (체험판: /devup-24)', () => {
    const under = (current: 'content' | 'notices') => {
      const { container, unmount } = render(
        <EditorTabs current={current} id={1} />,
      )
      return { container, unmount }
    }
    // As next/link writes them there: before the tabs are looked at.
    const get = HTMLAnchorElement.prototype.getAttribute
    HTMLAnchorElement.prototype.getAttribute = function (name) {
      const value = get.call(this, name)
      return name === 'href' && value ? `/devup-24${value}` : value
    }
    try {
      under('content').unmount()
      under('notices')
      expect(focused()).toBe('장애 공지')
    } finally {
      HTMLAnchorElement.prototype.getAttribute = get
    }
  })

  it.each([
    ['another page', 2, 'notices'],
    ['the same tab again', 1, 'content'],
  ] as const)('leaves the focus alone for %s', (_, id, current) => {
    const { rerender } = render(<EditorTabs key="a" current="content" id={1} />)
    rerender(<EditorTabs key="b" current={current} id={id} />)
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves the focus alone on a later visit', async () => {
    const { rerender } = render(<EditorTabs current="content" id={1} />)
    rerender(<p>다른 화면</p>)
    await settled()
    rerender(<EditorTabs current="notices" id={1} />)
    expect(document.activeElement).toBe(document.body)
  })
})
