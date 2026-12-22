import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import type { ReactElement } from 'react'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { CurrentCustomer } from '@/components/layout/CurrentCustomer'
import { ADMIN_MENU_ID } from '@/components/layout/menu'
import { ChannelTable } from '@/components/pages/channels/ChannelTable'
import { ChannelWindows } from '@/components/pages/channels/ChannelWindows'
import {
  events,
  monitors,
  moreKinds,
} from '@/components/pages/home/__tests__/fixtures'
import { MonitorCards } from '@/components/pages/home/MonitorCards'
import { MonitorTable } from '@/components/pages/home/MonitorTable'
import { RecentEvents } from '@/components/pages/home/RecentEvents'
import { IncidentTable } from '@/components/pages/incidents/IncidentTable'
import { StatusPageTable } from '@/components/pages/status-pages/StatusPageTable'
import type { Channel } from '@/lib/channels'
import { type Customer, ownersOf, scopeName } from '@/lib/customer'

import { CustomerSwitch } from '../CustomerSwitch'

const NOW = new Date('2026-11-06T05:10:00Z')
const view = { now: NOW, timezone: 'Asia/Seoul' }
const customer = (id: number, name: string): Customer => ({
  downCount: 0,
  id,
  monitorCount: 1,
  name,
  statusPageCount: 1,
})
const two = [customer(1, '데브파이브(사내)'), customer(2, '가나다 복지관')]
const ids = [{ customerId: 2, id: 1 }]

const lists: [string, (customers: Customer[] | null) => ReactElement][] = [
  [
    '감시 목록',
    (customers) => (
      <MonitorTable
        {...view}
        customers={customers}
        rows={[{ ...monitors[0], customerId: 2 }]}
      />
    ),
  ],
  [
    '감시 카드',
    (customers) => (
      <MonitorCards
        {...view}
        customers={customers}
        rows={[{ ...monitors[0], customerId: 2 }]}
      />
    ),
  ],
  [
    '최근 이벤트',
    (customers) => (
      <RecentEvents
        {...view}
        events={[events[0]]}
        owners={customers && ownersOf({ current: null, customers }, ids)}
      />
    ),
  ],
  [
    '장애 이력',
    (customers) => (
      <IncidentTable
        {...view}
        incidents={[
          {
            alertsSent: 1,
            durationSeconds: 60,
            id: 9,
            monitorId: 1,
            closedByPause: false,
            monitorName: '홈페이지',
            startedAt: '2026-11-06T05:00:00Z',
          },
        ]}
        owners={customers && ownersOf({ current: null, customers }, ids)}
      />
    ),
  ],
  [
    '알림 채널',
    (customers) => (
      <ChannelWindows
        customer={null}
        customers={customers}
        preview={{ when: '', zone: '' }}
        smtp={null}
      >
        <ChannelTable
          {...view}
          channels={[
            {
              customerId: 2,
              id: 3,
              isDefault: false,
              kind: 'slack',
              monitorCount: 1,
              name: '#장애알림',
            } as Channel,
          ]}
          customers={customers}
        />
      </ChannelWindows>
    ),
  ],
  [
    '상태 페이지',
    (customers) => (
      <StatusPageTable
        customer={null}
        customers={customers}
        origin="https://monitor.devfive.kr"
        pages={[
          {
            customerId: 2,
            id: 4,
            monitorCount: 1,
            overall: 'operational',
            slug: 'ganada',
            title: '서비스 상태',
          },
        ]}
      />
    ),
  ],
]

describe('whose each row is (명세 30:18821)', () => {
  it.each(lists)('%s: in 전체 보기 only', (_, list) => {
    const { container, rerender } = render(list(two))
    // On every row of the table and on every card.
    for (const row of container.querySelectorAll('tbody tr, li'))
      expect(row.textContent).toContain('가나다 복지관')
    rerender(list(null))
    expect(container.textContent).not.toContain('가나다 복지관')
  })

  it.each([
    ['an address without https://', 0, '가나다 복지관 · api.golden5.kr/health'],
    ['a batch job: the customer alone', -1, '가나다 복지관'],
  ])('%s', (_, at, expected) => {
    const batch = moreKinds.find((m) => m.kind === 'heartbeat')
    const row = at ? batch : monitors[0]
    const { container } = render(
      <MonitorCards
        {...view}
        customers={two}
        rows={[
          { ...row!, customerId: 2, target: 'https://api.golden5.kr/health' },
        ]}
      />,
    )
    const line = container.querySelector('[title="가나다 복지관"]')
    expect(line?.parentElement?.textContent).toBe(expected)
  })
})

describe('지금 고객 under the title (03-5-M, 03-6-M)', () => {
  it.each([
    ['one of two', two, two[1], '가나다 복지관'],
    ['전체 보기', two, null, '전체 보기'],
    ['a lone customer: nothing', [two[0]], two[0], ''],
  ])('%s', (_, customers, current, expected) => {
    const { container } = render(
      <CurrentCustomer name={scopeName({ current, customers })}>
        <AdminHeader live={false} title="대시보드" username="admin" />
      </CurrentCustomer>,
    )
    const title = container.querySelector('h1')
    expect(title?.textContent).toBe('대시보드')
    expect(title?.nextElementSibling?.textContent ?? '').toBe(expected)
  })
})

it('closes the 768~1023 menu with the list once one is chosen', async () => {
  const hide = mock()
  const close = mock()
  const { container } = render(
    <dialog id={ADMIN_MENU_ID} open>
      <CustomerSwitch current={null} customers={two} inMenu />
    </dialog>,
  )
  const menu = container.querySelector('dialog') as HTMLDialogElement
  menu.close = close
  const list = container.querySelector('section') as HTMLElement
  list.hidePopover = hide
  const every = [...list.querySelectorAll('button')].find((b) =>
    b.textContent?.startsWith('전체 보기'),
  )
  await act(async () => {
    fireEvent.click(every as HTMLElement)
  })
  expect([hide.mock.calls.length, close.mock.calls.length]).toEqual([1, 1])
})
