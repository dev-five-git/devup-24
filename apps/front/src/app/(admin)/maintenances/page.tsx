import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { FlashToast } from '@/components/common/FlashToast'
import { Icon } from '@/components/common/Icon'
import { LoadFailed } from '@/components/common/LoadFailed'
import { Tabs } from '@/components/common/Tabs'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { AddForCustomer } from '@/components/pages/home/AddForCustomer'
import { MaintenanceTable } from '@/components/pages/maintenances/MaintenanceTable'
import { MaintenanceToasts } from '@/components/pages/maintenances/MaintenanceToasts'
import { RunningCard } from '@/components/pages/maintenances/RunningCard'
import { newFor } from '@/lib/customer-data'
import {
  commonZone,
  endedRow,
  plannedRow,
  runningRow,
} from '@/lib/maintenance-text'
import {
  loadMaintenances,
  MAINTENANCE_TABS,
  maintenanceTab,
} from '@/lib/maintenances'

export const metadata: Metadata = { title: '점검 일정' }

/** SCR-10-5 31:40954, 10-4-2 65:58977, 10-6-2 65:58985. */
const EMPTY = {
  ended: { text: null, title: '지난 30일 동안 끝난 점검이 없습니다' },
  running: {
    text: '점검이 시작되면 여기에서 늘리거나 바로 끝낼 수 있습니다.',
    title: '지금 진행 중인 점검이 없습니다',
  },
  upcoming: {
    text: '배포나 서버 작업 전에 점검 일정을 넣으면 그동안 장애 알림이 가지 않습니다.',
    title: '예정된 점검이 없습니다',
  },
}

/** /maintenances 점검 일정 (SCR-10 31:40397 ~ 10-7, 명세 31:43264): 예정 · 진행 중 · 끝남. */
export default async function MaintenancesPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; saved?: string }>
} = {}) {
  const query = await searchParams
  const tab = maintenanceTab(query?.tab)
  const { lists, now, scope, username } = await loadMaintenances()
  const { customers: ask } = newFor(scope)
  const count = (n: number | undefined) => (n === undefined ? '' : ` (${n})`)
  const items = lists?.[tab] ?? []
  const sheet = { now, scope, zone: commonZone(items) }
  const rows = {
    ended: () => (lists?.ended ?? []).map((t) => endedRow(t, sheet)),
    running: () => (lists?.running ?? []).map((t) => runningRow(t, sheet)),
    upcoming: () => (lists?.upcoming ?? []).map((m) => plannedRow(m, sheet)),
  }[tab]()
  return (
    <>
      <AdminHeader live={false} title="점검 일정" username={username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <MaintenanceToasts>
          {/* 목록 머리 (명세 32:26393): under 600 the line on its own, the button full width under it. */}
          <Flex
            alignItems={['stretch', 'center']}
            flexDir={['column', 'row']}
            gap={['12px', '16px']}
          >
            <Text
              color="$sub"
              flex="1"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              정한 시간 동안 대상의 장애 알림을 멈추고 상태 페이지에 ‘점검
              중’으로 보여 줍니다.
            </Text>
            <AddForCustomer ask={ask} href="/maintenances/new" wide>
              점검 일정 추가
            </AddForCustomer>
          </Flex>
          <Tabs
            current={MAINTENANCE_TABS[tab]}
            label="점검 일정"
            tabs={[
              {
                href: MAINTENANCE_TABS.upcoming,
                label: `예정${count(lists?.upcoming.length)}`,
              },
              {
                href: MAINTENANCE_TABS.running,
                label: `진행 중${count(lists?.running.length)}`,
              },
              { href: MAINTENANCE_TABS.ended, label: '끝남' },
            ]}
          />
          {tab === 'running' && rows.length > 0 && (
            <VStack
              aria-label="진행 중인 점검"
              as="ul"
              gap={['8px', null, '12px']}
              listStyle="none"
              m="0"
              p="0"
            >
              {lists?.running.map((turn, i) => (
                <RunningCard
                  key={turn.id}
                  now={now}
                  owner={rows[i].owner}
                  turn={turn}
                />
              ))}
            </VStack>
          )}
          {rows.length > 0 ? (
            <MaintenanceTable rows={rows} tab={tab} zone={sheet.zone} />
          ) : (
            <Box
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
            >
              {lists ? (
                <VStack alignItems="center" gap="16px" px="24px" py="56px">
                  <Center bg="$subtle" borderRadius="28px" boxSize="56px">
                    <Icon bg="$sub" name="calendar-blank" size="28px" />
                  </Center>
                  <VStack alignItems="center" gap="6px">
                    <Text
                      color="$title"
                      textAlign="center"
                      typography="devup24Heading16SemiBold"
                      wordBreak="keep-all"
                    >
                      {EMPTY[tab].title}
                    </Text>
                    {EMPTY[tab].text && (
                      <Text
                        color="$sub"
                        textAlign="center"
                        typography="devup24Body14Regular"
                        wordBreak="keep-all"
                      >
                        {EMPTY[tab].text}
                      </Text>
                    )}
                  </VStack>
                  {tab === 'upcoming' && (
                    <AddForCustomer ask={ask} href="/maintenances/new">
                      점검 일정 추가
                    </AddForCustomer>
                  )}
                </VStack>
              ) : (
                <LoadFailed
                  description="잠시 뒤 다시 시도해 주세요."
                  title="점검 일정을 불러오지 못했습니다"
                />
              )}
            </Box>
          )}
          {tab === 'ended' && rows.length > 0 && (
            <Text color="$sub" typography="devup24Caption12Regular">
              끝난 점검은 30일 동안 보입니다.
            </Text>
          )}
        </MaintenanceToasts>
        {query?.saved && (
          <FlashToast param="saved" text="점검 일정을 저장했습니다" />
        )}
      </VStack>
    </>
  )
}
