import { describe, expect, it, mock } from 'bun:test'
import { render } from 'bun-test-env-dom'

let pathname = '/'
// Every test mocks the same next/navigation exports: Bun patches an already mocked module in place and cannot add names later.
mock.module('next/navigation', () => ({
  redirect: mock(),
  usePathname: () => pathname,
}))
mock.module('next/link', () => ({
  default: ({ children, ...props }: React.ComponentProps<'a'>) => (
    <a {...props}>{children}</a>
  ),
}))

const { isCurrent, SidebarNav } = await import('../SidebarNav')
const { AdminSidebar } = await import('../AdminSidebar')
const { AdminHeader, HELP_URL } = await import('../AdminHeader')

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
    expect(container).toMatchSnapshot()
  })
})
