import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'

let pathname = '/'
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  redirect: mock(),
  usePathname: () => pathname,
  useRouter: () => ({ refresh: () => undefined }),
}))

const { isCurrent, SidebarNav } = await import('../SidebarNav')
const { AdminSidebar } = await import('../AdminSidebar')
const { AdminHeader, HELP_URL } = await import('../AdminHeader')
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
  it('lists the phase 1 menu in two groups', () => {
    pathname = '/'
    const { container } = render(<SidebarNav openIncidents={0} />)
    const links = [...container.querySelectorAll('a')]
    expect(links.map((a) => a.textContent)).toEqual([
      '대시보드',
      '장애 이력',
      '상태 페이지',
      '알림 채널',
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
    const { container } = render(<AdminSidebar openIncidents={1} />)
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('Devup24')
    expect(container.textContent).toContain('v0.1.0')
    expect(container).toMatchSnapshot()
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
    expect(help?.getAttribute('rel')).toBe('noreferrer')
    expect(container.textContent).toContain('admin')
    // Mobile 360: menu button and the account icon, named for screen readers.
    const menu = container.querySelector('button[aria-label="메뉴 열기"]')
    expect(menu?.getAttribute('aria-controls')).toBe(ADMIN_MENU_ID)
    expect(menu?.getAttribute('aria-haspopup')).toBe('dialog')
    expect(container.textContent).toContain('계정 admin')
    expect(container).toMatchSnapshot()
  })
})

describe('AdminDrawer', () => {
  const drawer = () => {
    pathname = '/'
    const view = render(
      <>
        <AdminHeader title="대시보드" username="admin" />
        <AdminDrawer openIncidents={1} />
      </>,
    )
    const dialog = view.container.querySelector('dialog') as HTMLDialogElement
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
    ).toEqual(['대시보드', '장애 이력1', '상태 페이지', '알림 채널', '설정'])
    expect(dialog.textContent).toContain('v0.1.0')
    expect(dialog).toMatchSnapshot()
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
    const { UpdateBanner } = await import('../UpdateBanner')
    const latest = {
      notesUrl: 'https://example.com/v0.2.0',
      security: false,
      version: '0.2.0',
    }
    const shown = render(
      <UpdateBanner update={{ current: '0.1.0', latest, show: true }} />,
    ).container
    expect(shown.textContent).toStartWith('새 버전 v0.2.0가 나왔습니다')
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
