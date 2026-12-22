import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'

import { Button } from '../Button'
import { Checkbox } from '../Checkbox'
import { Icon } from '../Icon'
import { IconButton } from '../IconButton'
import { Select } from '../Select'
import { StatusBadge } from '../StatusBadge'
import { TextField } from '../TextField'
import { Toggle } from '../Toggle'

const { NavItem } = await import('../NavItem')

describe('Button links', () => {
  it('opens another site in a new tab', () => {
    const { container } = render(
      <Button external href="https://example.com/notes" icon="arrow-up-right">
        바뀐 점 보기
      </Button>,
    )
    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('https://example.com/notes')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toBe('noreferrer')
  })

  it('keeps in-app links in the same tab', () => {
    const { container } = render(
      <Button href="/channels">알림 채널 확인</Button>,
    )
    expect(container.querySelector('a')?.hasAttribute('target')).toBe(false)
  })

  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)(
    'renders the %s variant at both sizes',
    (variant) => {
      for (const size of ['md', 'sm'] as const) {
        const { container } = render(
          <Button size={size} touch variant={variant}>
            저장
          </Button>,
        )
        expect(container.querySelector('button')?.textContent).toBe('저장')
      }
    },
  )
})

describe('Button', () => {
  it('renders a native button with type=button by default', () => {
    const { container } = render(<Button>저장</Button>)
    const button = container.querySelector('button')
    expect(button?.getAttribute('type')).toBe('button')
    expect(button?.textContent).toBe('저장')
    expect(container).toMatchSnapshot()
  })

  it('keeps submit type, disabled state and icon', () => {
    const { container } = render(
      <Button disabled icon="plus" size="sm" type="submit" variant="secondary">
        추가
      </Button>,
    )
    const button = container.querySelector('button')
    expect(button?.getAttribute('type')).toBe('submit')
    expect(button?.disabled).toBe(true)
    expect(button?.querySelector('[aria-hidden]')).not.toBeNull()
    expect(container).toMatchSnapshot()
  })

  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)(
    'renders %s variant',
    (variant) => {
      const { container } = render(<Button variant={variant}>버튼</Button>)
      expect(container).toMatchSnapshot()
    },
  )
})

describe('Checkbox for table rows', () => {
  it('keeps the label for screen readers only and draws the indeterminate mark', () => {
    const { container } = render(
      <Checkbox data-select-all="" hideLabel label="모두 선택" />,
    )
    const input = container.querySelector('input') as HTMLInputElement
    expect(input.closest('label')?.textContent).toBe('모두 선택')
    // The box, the hidden label and the part that covers the whole cell (명세 42:42658).
    expect(container.querySelectorAll('label > *')).toHaveLength(3)
    // input, check mark, indeterminate bar (11:3828)
    expect(input.parentElement?.children).toHaveLength(3)
    expect(container).toMatchSnapshot()
  })
})

describe('Button as a link', () => {
  it('renders an anchor with the same look and no button type', () => {
    const { container } = render(
      <Button href="/monitors/new" icon="plus">
        감시 대상 추가
      </Button>,
    )
    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('/monitors/new')
    expect(link?.getAttribute('type')).toBeNull()
    expect(container.querySelector('button')).toBeNull()
    const button = render(
      <Button icon="plus">감시 대상 추가</Button>,
    ).container.querySelector('button')
    expect(button?.getAttribute('type')).toBe('button')
    // Same style classes apart from the link's text-decoration reset.
    const linkClasses = new Set(link?.className.split(' '))
    const buttonClasses = new Set(button?.className.split(' '))
    expect([...buttonClasses].filter((c) => !linkClasses.has(c))).toEqual([])
    expect([...linkClasses].filter((c) => !buttonClasses.has(c))).toHaveLength(
      1,
    )
    expect(container).toMatchSnapshot()
  })
})

describe('TextField', () => {
  it('links label, input and helper', () => {
    const { container } = render(
      <TextField helper="최대 100자" id="name" label="이름" name="name" />,
    )
    const input = container.querySelector('input')
    expect(container.querySelector('label')?.getAttribute('for')).toBe('name')
    expect(input?.id).toBe('name')
    expect(input?.getAttribute('aria-describedby')).toBe('name-message')
    expect(input?.hasAttribute('aria-invalid')).toBe(false)
    expect(container).toMatchSnapshot()
  })

  it('marks errors', () => {
    const { container } = render(
      <TextField error="이름을 입력해 주세요" id="name" label="이름" />,
    )
    const input = container.querySelector('input')
    expect(input?.getAttribute('aria-invalid')).toBe('true')
    expect(container.querySelector('#name-message')?.textContent).toBe(
      '이름을 입력해 주세요',
    )
    expect(container).toMatchSnapshot()
  })

  it('generates an id when none is given', () => {
    const { container } = render(<TextField label="이름" />)
    const input = container.querySelector('input')
    expect(input?.id).not.toBe('')
    expect(container.querySelector('label')?.getAttribute('for')).toBe(
      input?.id ?? null,
    )
  })
})

describe('Select', () => {
  it('renders a native select with options', () => {
    const { container } = render(
      <Select aria-label="주기" defaultValue="60">
        <option value="30">30초</option>
        <option value="60">60초</option>
      </Select>,
    )
    expect(container.querySelector('select')?.value).toBe('60')
    expect(container).toMatchSnapshot()
  })
})

describe('Checkbox and Toggle', () => {
  it('renders a labelled native checkbox', () => {
    const { container } = render(
      <Checkbox defaultChecked label="Slack #장애알림" />,
    )
    const input = container.querySelector('input')
    expect(input?.type).toBe('checkbox')
    expect(input?.checked).toBe(true)
    expect(container.querySelector('label')?.textContent).toBe(
      'Slack #장애알림',
    )
    expect(container).toMatchSnapshot()
  })

  it('renders the toggle as a native checkbox', () => {
    const { container } = render(<Toggle aria-label="응답 글자 확인" />)
    const input = container.querySelector('input')
    expect(input?.type).toBe('checkbox')
    expect(input?.getAttribute('aria-label')).toBe('응답 글자 확인')
    expect(container).toMatchSnapshot()
  })
})

describe('NavItem', () => {
  it('marks the current page', () => {
    const { container } = render(
      <NavItem current href="/" icon="squares-four" label="대시보드" />,
    )
    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('/')
    expect(link?.getAttribute('aria-current')).toBe('page')
    expect(container).toMatchSnapshot()
  })

  it('shows a count badge', () => {
    const { container } = render(
      <NavItem count={2} href="/incidents" icon="siren" label="장애 이력" />,
    )
    const link = container.querySelector('a')
    expect(link?.hasAttribute('aria-current')).toBe(false)
    expect(link?.textContent).toBe('장애 이력2')
  })

  it('grows to 44px across the drawer when touch', () => {
    const drawn = render(
      <NavItem href="/" icon="squares-four" label="대시보드" />,
    ).container.querySelector('a')
    const touch = render(
      <NavItem href="/" icon="squares-four" label="대시보드" touch />,
    ).container.querySelector('a')
    expect(touch?.className).not.toBe(drawn?.className)
    expect(touch?.textContent).toBe('대시보드')
  })
})

describe('IconButton', () => {
  it('is a named native button showing only the icon', () => {
    let pressed = 0
    function press() {
      pressed += 1
    }
    const { container } = render(
      <IconButton icon="list" label="메뉴 열기" onClick={press} />,
    )
    const button = container.querySelector('button') as HTMLButtonElement
    expect(button.getAttribute('type')).toBe('button')
    expect(button.getAttribute('aria-label')).toBe('메뉴 열기')
    expect(button.textContent).toBe('')
    button.click()
    expect(pressed).toBe(1)
    expect(container).toMatchSnapshot()
  })

  it('submits when asked (✕ of the drawer closes its form method="dialog")', () => {
    const { container } = render(
      <IconButton icon="x" iconColor="$sub" label="메뉴 닫기" type="submit" />,
    )
    expect(container.querySelector('button')?.getAttribute('type')).toBe(
      'submit',
    )
  })
})

describe('StatusBadge and Icon', () => {
  it.each(['up', 'down', 'pending', 'maintenance', 'paused'] as const)(
    'renders %s',
    (status) => {
      const { container } = render(<StatusBadge status={status} />)
      expect(container).toMatchSnapshot()
    },
  )

  it('uses a custom label', () => {
    const { container } = render(<StatusBadge label="정상 운영" status="up" />)
    expect(container.textContent).toBe('정상 운영')
  })

  it('turns theme tokens into CSS variables and keeps raw colours', () => {
    const token = render(<Icon bg="$sub" name="bell" />).container
    expect(token.firstElementChild?.getAttribute('style')).toContain(
      'var(--sub)',
    )
    const raw = render(<Icon bg="#FFF" name="bell" />).container
    expect(raw.firstElementChild?.getAttribute('style')).toContain('#FFF')
  })

  it('hides icons from assistive technology', () => {
    const { container } = render(<Icon className="x" name="bell" />)
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe(
      'true',
    )
  })
})
