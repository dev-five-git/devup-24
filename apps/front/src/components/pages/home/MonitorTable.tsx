import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Checkbox } from '@/components/common/Checkbox'
import { Link } from '@/components/common/Link'
import {
  type MonitorStatus,
  StatusBadge,
} from '@/components/common/StatusBadge'
import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { Owner } from '@/components/customers/Owner'
import { type Customer, nameOf } from '@/lib/customer'
import { KIND_LABEL, uptimeLabel } from '@/lib/labels'
import {
  currentLatency,
  latencyLabel,
  type RowSource,
  shortAddress,
  subtitle,
} from '@/lib/rowText'

import { NoResults } from './NoResults'
import { RecentBars, type RecentCheck } from './RecentBars'
import { SelectionBar } from './SelectionBar'

export interface MonitorRow extends RowSource {
  id: number
  customerId: number
  name: string
  status: MonitorStatus
  recent: RecentCheck[]
  uptime24h: number | null
  lastLatencyMs: number | null
  tags: string[]
}

const COLUMNS: { label: string; w?: string }[] = [
  { label: '이름 · 주소' },
  { label: '종류', w: '88px' },
  { label: '상태', w: '120px' },
  { label: '최근 30회 확인', w: '204px' },
  { label: '24시간 가용률', w: '112px' },
  { label: '응답 시간', w: '88px' },
]

export interface MonitorTableProps {
  rows: MonitorRow[]
  timezone: string
  now: Date
  /**
   * 전체 보기: whose each one is, in the place of its tags (03-6 31:44083). Under 1280, where that
   * column would be out of view, on the second line of the name instead.
   */
  customers: Customer[] | null
}

/**
 * 감시 목록 (Figma 4:2151, 11:3826): a native table. The first column holds the row
 * checkboxes (name="ids") and the select-all box read by SelectionScope (SCR-03-9). A row turns
 * bg/subtle under the pointer; its first 56 is the checkbox and the rest opens 감시 상세
 * (명세 42:42657, 42:42658). With rows picked, SelectionBar lies over the column names.
 */
export function MonitorTable({
  rows,
  timezone,
  now,
  customers,
}: MonitorTableProps) {
  const columns = [
    ...COLUMNS,
    { label: customers ? '고객' : '태그', w: '112px' },
  ]
  return (
    <Box
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
      w="100%"
    >
      <TableScroll second="56">
        <Box
          as="table"
          borderCollapse="collapse"
          minW={customers ? ['848px', null, null, null, '960px'] : '960px'}
          tableLayout="fixed"
          w="100%"
        >
          <VisuallyHidden as="caption">감시 목록</VisuallyHidden>
          <Box as="thead" bg="$subtle">
            {/* 52 at 768~1023, picked or not: the bar's buttons are 44 there (명세 42:43631). */}
            <Box
              as="tr"
              borderBottom="solid 1px $borderDefault"
              h={['52px', null, null, '40px']}
              selectors={{
                '&:has([data-selection-bar])': { bg: '$primarySubtle' },
              }}
            >
              <Box
                as="th"
                p="0"
                pl="16px"
                scope="col"
                textAlign="left"
                w="56px"
              >
                <Checkbox data-select-all="" hideLabel label="모두 선택" />
              </Box>
              {columns.map((c, i) => (
                <Box
                  key={c.label}
                  // The column's name alone, not the bar's words, is read with each cell.
                  aria-label={i === 0 ? c.label : undefined}
                  as="th"
                  display={
                    customers && i === columns.length - 1
                      ? ['none', null, null, null, 'table-cell']
                      : undefined
                  }
                  p="0"
                  pr={i === columns.length - 1 ? '16px' : '0'}
                  scope="col"
                  textAlign="left"
                  w={c.w}
                >
                  <Text
                    color="$sub"
                    typography="devup24Caption12SemiBold"
                    whiteSpace="pre"
                  >
                    {c.label}
                  </Text>
                  {i === 0 && <SelectionBar />}
                </Box>
              ))}
            </Box>
          </Box>
          <Box as="tbody">
            {rows.length === 0 && (
              <Box as="tr">
                <Box as="td" colSpan={columns.length + 1} p="0">
                  <NoResults />
                </Box>
              </Box>
            )}
            {rows.map((m) => (
              <Box
                key={m.id}
                as="tr"
                borderBottom="solid 1px $borderDefault"
                h="60px"
                selectors={{
                  '&:has(input[name="ids"]:checked)': { bg: '$primarySubtle' },
                  '&:hover:not(:has(input[name="ids"]:checked))': {
                    bg: '$subtle',
                  },
                  // Pressed, not on the checkbox: one step darker, a picked row in its own
                  // colour (명세 44:44575).
                  '&:has(a:active):not(:has(input[name="ids"]:checked))': {
                    bg: '$muted',
                  },
                  '&:has(a:active):has(input[name="ids"]:checked)': {
                    bg: '$primarySubtlePressed',
                  },
                  '&:last-child': { borderBottom: 'none' },
                }}
              >
                <Box as="td" p="0" pl="16px">
                  <Checkbox
                    data-paused={m.status === 'paused'}
                    hideLabel
                    label={`${m.name} 선택`}
                    name="ids"
                    value={String(m.id)}
                  />
                </Box>
                <Box as="td" p="0">
                  <VStack gap="2px" justifyContent="center" minW="0">
                    <Text
                      _focusVisible={{
                        outline: '2px solid $ring',
                        outlineOffset: '2px',
                      }}
                      alignSelf="flex-start"
                      as={Link}
                      borderRadius="4px"
                      color="$title"
                      props={{ href: `/monitors/${m.id}` }}
                      selectors={{
                        // The row in view after the checkbox: this cell is kept 56 from the left
                        // (TableScroll), so the two areas meet there with no gap.
                        '&::after': {
                          bottom: '0',
                          content: '""',
                          left: '0',
                          pos: 'absolute',
                          top: '0',
                          w: 'calc(100cqw - 56px)',
                        },
                      }}
                      textDecoration="none"
                      typography="devup24Body14SemiBold"
                      whiteSpace="pre"
                    >
                      {m.name}
                    </Text>
                    {customers && (
                      <Box
                        display={['block', null, null, null, 'none']}
                        pr="12px"
                      >
                        <Owner
                          address={shortAddress(m, timezone, now)}
                          name={nameOf(customers, m.customerId)}
                        />
                      </Box>
                    )}
                    <Text
                      color="$sub"
                      display={
                        customers
                          ? ['none', null, null, null, 'block']
                          : undefined
                      }
                      overflow="hidden"
                      textOverflow="ellipsis"
                      typography="devup24Caption12Regular"
                      whiteSpace="nowrap"
                    >
                      {subtitle(m, timezone, now)}
                    </Text>
                  </VStack>
                </Box>
                <Box as="td" p="0">
                  <Text
                    color="$textDefault"
                    typography="devup24Body14Regular"
                    whiteSpace="pre"
                  >
                    {KIND_LABEL[m.kind]}
                  </Text>
                </Box>
                <Box as="td" p="0">
                  <Flex>
                    <StatusBadge status={m.status} />
                  </Flex>
                </Box>
                <Box as="td" p="0">
                  <RecentBars recent={m.recent} />
                </Box>
                <Box as="td" p="0">
                  <Text
                    color={
                      m.uptime24h === null
                        ? '$textDefault'
                        : m.status === 'down'
                          ? '$statusDownFg'
                          : '$title'
                    }
                    typography={
                      m.uptime24h === null
                        ? 'devup24Body14Regular'
                        : 'devup24Body14Medium'
                    }
                    whiteSpace="pre"
                  >
                    {uptimeLabel(m.uptime24h)}
                  </Text>
                </Box>
                <Box as="td" p="0">
                  <Text
                    color="$textDefault"
                    typography="devup24Body14Regular"
                    whiteSpace="pre"
                  >
                    {latencyLabel(currentLatency(m))}
                  </Text>
                </Box>
                <Box
                  as="td"
                  display={
                    customers
                      ? ['none', null, null, null, 'table-cell']
                      : undefined
                  }
                  p="0"
                  pr="16px"
                >
                  {customers ? (
                    <Text
                      color="$textDefault"
                      display="block"
                      overflow="hidden"
                      textOverflow="ellipsis"
                      title={nameOf(customers, m.customerId)}
                      typography="devup24Body14Regular"
                      whiteSpace="nowrap"
                    >
                      {nameOf(customers, m.customerId)}
                    </Text>
                  ) : (
                    <Flex gap="4px" overflow="hidden">
                      {m.tags.map((tag) => (
                        <Flex
                          key={tag}
                          bg="$muted"
                          borderRadius="6px"
                          flexShrink="0"
                          px="8px"
                          py="2px"
                        >
                          <Text
                            color="$textDefault"
                            typography="devup24Caption12Medium"
                            whiteSpace="pre"
                          >
                            {tag}
                          </Text>
                        </Flex>
                      ))}
                    </Flex>
                  )}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </TableScroll>
    </Box>
  )
}
