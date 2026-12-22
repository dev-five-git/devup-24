import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

import { version } from '../../../../package.json'
import { stableIds } from '../../../../test-preload'

let pathname = '/'
const alone = {
  downCount: 0,
  id: 1,
  monitorCount: 4,
  name: '기본',
  statusPageCount: 1,
}
const scope = { current: alone, customers: [alone] }
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: mock(),
  usePathname: () => pathname,
  useRouter: () => ({ refresh: () => undefined }),
}))

const { isCurrent, SidebarNav } = await import('../SidebarNav')
const { AdminSidebar } = await import('../AdminSidebar')
const { AdminHeader, GITHUB_URL, HELP_URL } = await import('../AdminHeader')
const { AdminDrawer } = await import('../AdminDrawer')
const { ADMIN_MENU_ID } = await import('../menu')

describe('isCurrent', () => {
  it('keeps 대시보드 selected on monitor screens', () => {
    expect(isCurrent('/', '/')).toBe(true)
    expect(isCurrent('/monitors/3', '/')).toBe(true)
    expect(isCurrent('/incidents', '/')).toBe(false)
    expect(isCurrent('/incidents/9', '/incidents')).toBe(true)
    expect(isCurrent('/incidents-x', '/incidents')).toBe(false)
    expect(isCurrent('/settings', '/settings')).toBe(true)
  })
})

describe('SidebarNav', () => {
  it('lists the menu in two groups', () => {
    pathname = '/'
    const { container } = render(<SidebarNav openIncidents={0} />)
    const links = [...container.querySelectorAll('a')]
    expect(links.map((a) => a.textContent)).toEqual([
      '대시보드',
      '장애 이력',
      '상태 페이지',
      '점검 일정',
      '알림 채널',
      '고객 관리',
      '설정',
    ])
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe(
      '대시보드',
    )
    expect(container.querySelector('nav')?.getAttribute('aria-label')).toBe(
      '관리 메뉴',
    )
  })

  it('counts open incidents and follows the path', () => {
    pathname = '/incidents/4'
    const { container } = render(<SidebarNav openIncidents={2} />)
    const current = container.querySelector('[aria-current="page"]')
    expect(current?.getAttribute('href')).toBe('/incidents')
    expect(current?.textContent).toBe('장애 이력2')
  })
})

describe('AdminSidebar', () => {
  it('shows the logo, menu and version', () => {
    pathname = '/'
    const { container } = render(
      <AdminSidebar openIncidents={1} scope={scope} />,
    )
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('Devup24')
    expect(container.textContent).toContain('v' + version)
    expect(stableIds(container)).toMatchSnapshot()
  })
})

describe('AdminHeader', () => {
  it('shows the title, live badge, help and account', () => {
    const { container } = render(
      <AdminHeader title="대시보드" username="admin" />,
    )
    expect(container.querySelector('h1')?.textContent).toBe('대시보드')
    expect(container.textContent).toContain('실시간')
    const help = container.querySelector('a[aria-label="도움말"]')
    expect(help?.getAttribute('href')).toBe(HELP_URL)
    // The public repository right after 도움말, in a new tab (대표 13:16).
    const github = help?.nextElementSibling
    expect(github?.getAttribute('aria-label')).toBe('GitHub 저장소')
    expect(github?.getAttribute('href')).toBe(GITHUB_URL)
    expect(github?.getAttribute('target')).toBe('_blank')
    expect(help?.getAttribute('rel')).toBe('noreferrer')
    expect(container.textContent).toContain('admin')
    // Mobile 360: menu button and the account icon, named for screen readers.
    const menu = container.querySelector('button[aria-label="메뉴 열기"]')
    expect(menu?.getAttribute('aria-controls')).toBe(ADMIN_MENU_ID)
    expect(menu?.getAttribute('aria-haspopup')).toBe('dialog')
    expect(
      container
        .querySelector('button[aria-label="계정 admin"]')
        ?.getAttribute('aria-haspopup'),
    ).toBe('menu')
    expect(stableIds(container)).toMatchSnapshot()
  })
})

describe('AdminDrawer', () => {
  const drawer = () => {
    pathname = '/'
    const view = render(
      <>
        <AdminHeader title="대시보드" username="admin" />
        <AdminDrawer openIncidents={1} scope={scope} />
      </>,
    )
    // The header's account menu has its own dialog (비밀번호 바꾸기); pick the drawer by id.
    const dialog = view.container.querySelector(
      `dialog#${ADMIN_MENU_ID}`,
    ) as HTMLDialogElement
    const open = () =>
      fireEvent.click(
        view.container.querySelector(
          'button[aria-label="메뉴 열기"]',
        ) as HTMLButtonElement,
      )
    return { dialog, open, view }
  }

  it('holds the logo, the 44px menu, close and version', () => {
    const { dialog } = drawer()
    expect(dialog.id).toBe(ADMIN_MENU_ID)
    expect(dialog.getAttribute('aria-label')).toBe('관리 메뉴')
    expect(dialog.querySelector('img')?.getAttribute('alt')).toBe('Devup24')
    const close = dialog.querySelector('button[aria-label="메뉴 닫기"]')
    expect(close?.getAttribute('type')).toBe('submit')
    expect(close?.closest('form')?.getAttribute('method')).toBe('dialog')
    expect(
      [...dialog.querySelectorAll('nav a')].map((a) => a.textContent),
    ).toEqual([
      '대시보드',
      '장애 이력1',
      '상태 페이지',
      '점검 일정',
      '알림 채널',
      '고객 관리',
      '설정',
    ])
    expect(dialog.textContent).toContain('v' + version)
    // 명세 44:44577: the repository right above the version; 도움말 is not in the menu.
    const github = dialog.querySelector(`a[href="${GITHUB_URL}"]`)
    expect(github?.textContent).toBe('GitHub')
    expect(github?.getAttribute('target')).toBe('_blank')
    expect(github?.parentElement?.nextElementSibling?.textContent).toBe(
      'v' + version,
    )
    expect(dialog.querySelector(`a[href="${HELP_URL}"]`)).toBeNull()
    expect(stableIds(dialog)).toMatchSnapshot()
  })

  it('opens from the menu button as a modal and closes outside or on a link', () => {
    const { dialog, open } = drawer()
    expect(dialog.open).toBe(false)
    open()
    expect(dialog.open).toBe(true)
    // A press inside the drawer keeps it open.
    fireEvent.click(dialog.querySelector('nav') as HTMLElement)
    expect(dialog.open).toBe(true)
    // The backdrop belongs to the dialog element itself.
    fireEvent.click(dialog)
    expect(dialog.open).toBe(false)
    open()
    fireEvent.click(dialog.querySelector('a[href="/channels"]') as HTMLElement)
    expect(dialog.open).toBe(false)
  })
})

describe('UpdateBanner', () => {
  it('names an ordinary release plainly and hides when closed', async () => {
    const { UpdateBanner } =
      await import('@/components/pages/home/UpdateBanner')
    const latest = {
      notesUrl: 'https://example.com/v0.2.0',
      security: false,
      version: '0.2.0',
    }
    const shown = render(
      <UpdateBanner update={{ current: '0.1.0', latest, show: true }} />,
    ).container
    expect(shown.textContent).toStartWith('새 버전 v0.2.0이 나왔습니다')
    expect(shown.firstElementChild).toMatchSnapshot()
    const closed = render(
      <UpdateBanner update={{ current: '0.1.0', latest, show: false }} />,
    ).container
    expect(closed.innerHTML).toBe('')
    const none = render(
      <UpdateBanner update={{ current: '0.1.0', latest: null, show: true }} />,
    ).container
    expect(none.innerHTML).toBe('')
  })
})

describe('AccountMenu', () => {
  const menu = async () => {
    const { AccountMenu } = await import('../AccountMenu')
    const view = render(<AccountMenu username="admin" variant="chip" />)
    const button = view.container.querySelector(
      'button[aria-haspopup="menu"]',
    ) as HTMLButtonElement
    const list = view.container.querySelector('[role="menu"]') as HTMLElement
    const items = () => [
      ...list.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ]
    return { button, items, list, view }
  }
  const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

  it('opens on the account button with 비밀번호 바꾸기 and 로그아웃', async () => {
    const { button, items, list } = await menu()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.textContent).toBe('admin')
    fireEvent.click(button)
    await frame()
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(list.getAttribute('aria-label')).toBe('계정')
    expect(list.textContent).toBe('admin관리자비밀번호 바꾸기로그아웃')
    expect(document.activeElement).toBe(items()[0])
    expect(items()[1].closest('form')).not.toBeNull()
    expect(stableIds(list)).toMatchSnapshot()
  })

  it('moves with ↑↓ Home End and closes on Esc back to the button', async () => {
    const { button, items, list } = await menu()
    fireEvent.keyDown(button, { key: 'ArrowUp' })
    await frame()
    expect(document.activeElement).toBe(items()[1])
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items()[0])
    fireEvent.keyDown(list, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(items()[1])
    fireEvent.keyDown(list, { key: 'Home' })
    expect(document.activeElement).toBe(items()[0])
    fireEvent.keyDown(list, { key: 'End' })
    expect(document.activeElement).toBe(items()[1])
    fireEvent.keyDown(list, { key: 'x' })
    fireEvent.keyDown(list, { key: 'Escape' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
    fireEvent.keyDown(button, { key: 'Enter' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('closes on Tab, on a second press and on a press outside', async () => {
    const { button, list } = await menu()
    fireEvent.keyDown(button, { key: 'ArrowDown' })
    fireEvent.keyDown(list, { key: 'Tab' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    fireEvent.pointerDown(list)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    fireEvent.pointerDown(document.body)
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('opens 비밀번호 바꾸기 with focus in the first field', async () => {
    const { button, items, view } = await menu()
    fireEvent.click(button)
    fireEvent.click(items()[0])
    const dialog = view.container.querySelector('dialog') as HTMLDialogElement
    expect(dialog.open).toBe(true)
    expect(document.activeElement?.getAttribute('name')).toBe('currentPassword')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    // [취소] closes and returns focus to the account button.
    fireEvent.click(
      [...dialog.querySelectorAll('button')].find(
        (b) => b.textContent === '취소',
      ) as HTMLButtonElement,
    )
    expect(dialog.open).toBe(false)
    fireEvent(dialog, new Event('close'))
    expect(document.activeElement).toBe(button)
  })

  it('is a 44px icon button on Mobile 360', async () => {
    const { AccountMenu } = await import('../AccountMenu')
    const { container } = render(
      <AccountMenu username="admin" variant="icon" />,
    )
    const button = container.querySelector('button') as HTMLButtonElement
    expect(button.getAttribute('aria-label')).toBe('계정 admin')
    expect(button.textContent).toBe('')
  })
})
