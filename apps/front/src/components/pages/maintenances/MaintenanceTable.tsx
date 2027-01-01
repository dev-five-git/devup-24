'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { cancelMaintenance } from '@/actions/maintenances'
import { ActionSheet } from '@/components/common/ActionSheet'
import { Button } from '@/components/common/Button'
import { ListCard } from '@/components/common/ListCard'
import { type RowAction, RowMenu } from '@/components/common/RowMenu'
import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { Owner } from '@/components/customers/Owner'
import type { MaintenanceRow } from '@/lib/maintenance-text'
import type { MaintenanceTab } from '@/lib/maintenances'

import { AskWindow } from './AskWindow'
import { useSay } from './say'

const NAME: Record<MaintenanceTab, string> = {
  ended: '끝난 점검',
  running: '진행 중인 점검',
  upcoming: '예정된 점검',
}

/** 결과 of 끝남 (65:58769). */
function Outcome({ children }: { children: string }) {
  return (
    <Center
      bg="$muted"
      borderRadius="12px"
      flexShrink="0"
      h="24px"
      px="10px"
      w="fit-content"
    >
      <Text
        color="$textDefault"
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {children}
      </Text>
    </Center>
  )
}

/** A cell of one line, cut at its end. */
function Cell({ children }: { children: string }) {
  return (
    <Text
      as="div"
      color="$textDefault"
      overflow="hidden"
      textOverflow="ellipsis"
      title={children}
      typography="devup24Body14Regular"
      whiteSpace="nowrap"
    >
      {children}
    </Text>
  )
}

/**
 * The table of each tab of 점검 일정 (SCR-10 31:40540, 10-4 31:40777, 10-6 65:58749): one ⋯ for
 * 수정 · 취소 under 1280, a card each under 768 (폭별 전환 명세 32:26393). 진행 중 has no cards
 * here: RunningCard says it all there.
 */
export function MaintenanceTable({
  tab,
  rows,
  zone,
}: {
  tab: MaintenanceTab
  rows: MaintenanceRow[]
  /** "GMT+9" of all of them; null when each line says its own. */
  zone: string | null
}) {
  const say = useSay()
  const [asked, setAsked] = useState<MaintenanceRow>()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const ended = tab === 'ended'
  const actions = (row: MaintenanceRow): RowAction[] => [
    ...(row.edit
      ? [{ href: row.edit, icon: 'pencil-simple', label: '수정' } as const]
      : []),
    ...(row.cancel
      ? [
          {
            // By itself in a menu 취소 would read as closing it (검수 20:38).
            danger: true,
            icon: 'x',
            label: '점검 취소',
            onSelect: () => {
              setAsked(row)
              setOpen(true)
            },
          } as const,
        ]
      : []),
  ]
  function cancel(id: number) {
    start(async () => {
      const ok = await cancelMaintenance(id)
      setOpen(false)
      if (ok) say(true, '점검을 취소했습니다')
      else say(false, '취소하지 못했습니다', '잠시 뒤 다시 시도해 주세요.')
    })
  }
  return (
    <>
      <Box
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        display={['none', null, 'block']}
        overflow="hidden"
      >
        <TableScroll end={!ended}>
          <Box
            as="table"
            borderCollapse="collapse"
            minW="880px"
            tableLayout="fixed"
            w="100%"
          >
            <VisuallyHidden as="caption">{NAME[tab]}</VisuallyHidden>
            <Box as="thead" bg="$subtle">
              <Box as="tr" h="36px">
                {[
                  '제목',
                  zone ? `시간 (${zone})` : '시간',
                  ended ? '결과' : '반복',
                  '대상',
                  '알릴 상태 페이지',
                ].map((label, i) => (
                  <Box
                    key={label}
                    as="th"
                    p="0"
                    pl={i === 0 ? '24px' : '12px'}
                    pr={ended && i === 4 ? '24px' : undefined}
                    scope="col"
                    textAlign="left"
                    // 끝남 has no buttons, so its columns are wider (65:58750).
                    w={
                      i === 0
                        ? undefined
                        : i === 1
                          ? ended
                            ? '252px'
                            : '232px'
                          : i === 2
                            ? ended
                              ? '132px'
                              : '112px'
                            : i === 3
                              ? ended
                                ? '172px'
                                : ['132px', null, null, null, '152px']
                              : ended
                                ? '236px'
                                : ['172px', null, null, null, '212px']
                    }
                  >
                    <Text
                      color="$sub"
                      typography="devup24Caption12SemiBold"
                      whiteSpace="pre"
                    >
                      {label}
                    </Text>
                  </Box>
                ))}
                {!ended && (
                  <Box
                    as="th"
                    p="0"
                    pl="12px"
                    pr={['12px', null, null, null, '24px']}
                    scope="col"
                    w={
                      tab === 'running'
                        ? ['68px', null, null, null, '156px']
                        : ['68px', null, null, null, '186px']
                    }
                  >
                    <VisuallyHidden>할 일</VisuallyHidden>
                  </Box>
                )}
              </Box>
            </Box>
            <Box as="tbody">
              {rows.map((row) => (
                <Box
                  key={row.key}
                  as="tr"
                  borderTop="solid 1px $borderDefault"
                  h={ended || row.owner ? '56px' : '48px'}
                >
                  <Box as="td" p="0" pl="24px">
                    <Cell>{row.title}</Cell>
                    <Owner name={row.owner} />
                  </Box>
                  <Box as="td" p="4px 0 4px 12px">
                    <VStack gap="2px">
                      <Text
                        color="$textDefault"
                        typography="devup24Body14Regular"
                        wordBreak="keep-all"
                      >
                        {row.when}
                      </Text>
                      {row.note && (
                        <Text
                          color="$sub"
                          typography="devup24Caption12Regular"
                          wordBreak="keep-all"
                        >
                          {row.note}
                        </Text>
                      )}
                    </VStack>
                  </Box>
                  <Box as="td" p="4px 0 4px 12px">
                    {ended ? (
                      <Outcome>{row.kind}</Outcome>
                    ) : (
                      <Text
                        color="$textDefault"
                        typography="devup24Body14Regular"
                        wordBreak="keep-all"
                      >
                        {row.kind}
                      </Text>
                    )}
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    <Cell>{row.targets}</Cell>
                  </Box>
                  <Box as="td" p="0" pl="12px" pr={ended ? '24px' : undefined}>
                    <Cell>{row.pages ?? '-'}</Cell>
                  </Box>
                  {!ended && (
                    <Box
                      as="td"
                      p="0"
                      pl="12px"
                      pr={['12px', null, null, null, '24px']}
                    >
                      <Flex
                        display={['flex', null, null, null, 'none']}
                        justifyContent="flex-end"
                      >
                        <RowMenu actions={actions(row)} label={row.title} />
                      </Flex>
                      <Flex
                        display={['none', null, null, null, 'flex']}
                        gap="4px"
                      >
                        {actions(row).map((a) => {
                          const label = a.danger ? '취소' : a.label
                          return (
                            <Button
                              key={a.label}
                              aria-label={`${row.title} ${label}`}
                              href={a.href}
                              icon={a.icon}
                              onClick={a.onSelect}
                              size="sm"
                              variant="ghost"
                            >
                              {label}
                            </Button>
                          )
                        })}
                      </Flex>
                    </Box>
                  )}
                </Box>
              ))}
            </Box>
          </Box>
        </TableScroll>
      </Box>
      {tab !== 'running' && (
        <VStack
          aria-label={NAME[tab]}
          as="ul"
          display={['flex', null, 'none']}
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
        >
          {rows.map((row) => (
            <Box key={row.key} as="li">
              <ListCard
                badge={ended && <Outcome>{row.kind}</Outcome>}
                facts={[
                  ['대상', row.targets],
                  ...(row.pages
                    ? [['알릴 상태 페이지', row.pages] as [string, string]]
                    : []),
                ]}
                lastFactAlone
                menu={
                  !ended && (
                    <ActionSheet actions={actions(row)} label={row.title} />
                  )
                }
                owner={row.owner}
                sub={
                  <>
                    <Text
                      color="$textDefault"
                      display="block"
                      typography="devup24Body14Regular"
                      whiteSpace="normal"
                      wordBreak="keep-all"
                    >
                      {row.when}
                    </Text>
                    {row.note && (
                      <Text display="block" mt="2px">
                        {row.note}
                      </Text>
                    )}
                  </>
                }
                title={row.title}
              />
            </Box>
          ))}
        </VStack>
      )}
      {asked?.cancel && (
        <AskWindow
          body={asked.cancel.body}
          danger
          go={asked.note ? '모두 취소' : '점검 취소'}
          name={asked.title}
          onGo={() => cancel((asked.cancel as { id: number }).id)}
          onStay={() => setOpen(false)}
          open={open}
          pending={pending}
          stay="그대로 두기"
          title={asked.cancel.title}
          waiting="취소하는 중…"
          when={
            <>
              {asked.cancel.when}
              <Box as="span" display={['none', null, 'inline']}>
                {` · ${asked.targets}`}
              </Box>
            </>
          }
        />
      )}
    </>
  )
}
