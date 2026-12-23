import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { CheckText } from '@/components/checks/CheckText'
import { ReceivedRow } from '@/components/checks/ReceivedRow'
import { AutoSubmit } from '@/components/common/AutoSubmit'
import { Form } from '@/components/common/Form'
import { Icon } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { TableScroll } from '@/components/common/TableScroll'
import { Toggle } from '@/components/common/Toggle'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { checkTime, dayTime, duration } from '@/lib/format'
import { checkedText } from '@/lib/incident-text'
import { latencyLabel } from '@/lib/rowText'

import { KEPT, monitorHref } from './address'
import type { Period } from './periods'

export interface HistoryData {
  items: {
    checkedAt: string
    ok: boolean
    latencyMs: number | null
    text: string
    /** Batch jobs: 소요 시간 from the push. */
    durationSeconds?: number | null
    /** The start of what came, when its text or JSON value was not as expected. */
    received?: string | null
    /** DNS: '203.0.113.7 → 203.0.113.10' when the answer is not the one before. */
    valueChange?: string | null
  }[]
  page: number
  pageSize: number
  total: number
}

export interface CheckHistoryProps {
  monitorId: number
  history: HistoryData
  failedOnly: boolean
  /** Kept in the page links (기간 tab). */
  period?: Period
  timezone: string
  now: Date
  /** A batch job: 신호 기록 (04-3 11:10435, 명세 11:11611) instead of 최근 확인 기록. */
  job?: boolean
}

const COLUMNS: { label: string; w?: string }[] = [
  { label: '시각', w: '168px' },
  { label: '결과', w: '140px' },
  { label: '응답 시간', w: '140px' },
  { label: '내용' },
]

const JOB_COLUMNS: { label: string; w?: string }[] = [
  { label: '시각', w: '200px' },
  { label: '결과', w: '180px' },
  { label: '소요 시간', w: '180px' },
  { label: '내용' },
]

/** Page buttons of the pager (hover $muted, pressed $pressed, focus ring). */
const PAGE = {
  _active: { bg: '$pressed' },
  _focusVisible: { outline: '2px solid $ring', outlineOffset: '2px' },
  _hover: { bg: '$muted' },
  borderRadius: '6px',
  boxSize: '28px',
} as const

/** Five page numbers around the current one. */
export function pageWindow(page: number, pages: number): number[] {
  const start = Math.max(1, Math.min(page - 2, pages - 4))
  return Array.from({ length: Math.min(5, pages) }, (_, i) => start + i)
}

/**
 * 최근 확인 기록 (SCR-04 4:3905): ten checks a page, newest first; 실패만 보기 narrows to
 * failures. 내용 is the result or 실패 이유 문구, never the raw error.
 */
export function CheckHistory({
  monitorId,
  history,
  failedOnly,
  period,
  timezone,
  now,
  job = false,
}: CheckHistoryProps) {
  const title = job ? '신호 기록' : '최근 확인 기록'
  const columns = job ? JOB_COLUMNS : COLUMNS
  const pages = Math.max(1, Math.ceil(history.total / history.pageSize))
  const page = Math.min(history.page, pages)
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
    >
      <Flex alignItems="center" px="20px" py="16px">
        <Text
          as="h3"
          color="$title"
          flex="1"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          {title}
        </Text>
        {/* A link back to all checks turns the switch off. */}
        <AutoSubmit values={{ failed: failedOnly ? '1' : '' }}>
          <Flex
            alignItems="center"
            as={Form}
            gap="8px"
            props={{
              action: `/monitors/${monitorId}`,
              keep: KEPT.filter,
              scroll: false,
            }}
          >
            {period && <input name="period" type="hidden" value={period} />}
            <Toggle
              defaultChecked={failedOnly}
              id="failed-only"
              name="failed"
              value="1"
            />
            <Text
              as="label"
              color="$textDefault"
              htmlFor="failed-only"
              typography="devup24Body14Medium"
              whiteSpace="pre"
            >
              실패만 보기
            </Text>
          </Flex>
        </AutoSubmit>
      </Flex>
      <TableScroll>
        <Box
          as="table"
          borderCollapse="collapse"
          minW={job ? '800px' : '688px'}
          tableLayout="fixed"
          w="100%"
        >
          <VisuallyHidden as="caption">{title}</VisuallyHidden>
          <Box as="thead" bg="$subtle">
            <Box as="tr" borderBottom="solid 1px $borderDefault" h="40px">
              {columns.map((c, i) => (
                <Box
                  key={c.label}
                  as="th"
                  p="0"
                  pl={i === 0 ? '20px' : '0'}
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
                </Box>
              ))}
            </Box>
          </Box>
          <Box as="tbody">
            {history.items.length === 0 && (
              <Box as="tr">
                <Box
                  as="td"
                  colSpan={columns.length}
                  px="20px"
                  py="20px"
                  textAlign="center"
                >
                  <Text color="$sub" typography="devup24Body14Regular">
                    {
                      {
                        check: failedOnly
                          ? '실패한 확인이 없습니다.'
                          : '아직 확인 기록이 없습니다.',
                        job: failedOnly
                          ? '실패한 기록이 없습니다.'
                          : '아직 신호 기록이 없습니다.',
                      }[job ? 'job' : 'check']
                    }
                  </Text>
                </Box>
              </Box>
            )}
            {history.items.map((item) => {
              const cells = (
                <>
                  <Box as="td" p="0" pl="20px">
                    <Text
                      color="$title"
                      typography="devup24Body14Medium"
                      whiteSpace="pre"
                    >
                      {job
                        ? dayTime(item.checkedAt, timezone)
                        : checkTime(item.checkedAt, timezone, now)}
                    </Text>
                  </Box>
                  <Box as="td" p="0">
                    <Flex alignItems="center" gap="6px">
                      <Icon
                        bg={item.ok ? '$statusUpFg' : '$statusDownFg'}
                        name={item.ok ? 'check-circle-fill' : 'x-circle-fill'}
                        size="16px"
                      />
                      <Text
                        color={item.ok ? '$statusUpFg' : '$statusDownFg'}
                        typography="devup24Body14SemiBold"
                        whiteSpace="pre"
                      >
                        {item.ok ? '성공' : '실패'}
                      </Text>
                    </Flex>
                  </Box>
                  <Box as="td" p="0">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Regular"
                      whiteSpace="pre"
                    >
                      {job
                        ? item.durationSeconds == null
                          ? '-'
                          : duration(item.durationSeconds)
                        : latencyLabel(item.latencyMs)}
                    </Text>
                  </Box>
                </>
              )
              return typeof item.received === 'string' ? (
                <ReceivedRow
                  key={item.checkedAt}
                  columns={columns.length}
                  line="bottom"
                  received={item.received}
                  side="20px"
                  text={item.text}
                >
                  {cells}
                </ReceivedRow>
              ) : (
                <Box
                  key={item.checkedAt}
                  as="tr"
                  borderBottom="solid 1px $borderDefault"
                  h="44px"
                >
                  {cells}
                  <Box as="td" p="0" pr="20px">
                    <CheckText
                      text={checkedText(item)}
                      valueChanged={Boolean(item.valueChange)}
                    />
                  </Box>
                </Box>
              )
            })}
          </Box>
        </Box>
      </TableScroll>
      {pages > 1 && (
        <Flex
          alignItems="center"
          aria-label="확인 기록 쪽"
          as="nav"
          gap="4px"
          justifyContent="center"
          py="12px"
        >
          <Center
            {...PAGE}
            aria-disabled={page === 1}
            aria-label="이전 쪽"
            as={Link}
            props={{
              href: monitorHref(monitorId, {
                failedOnly,
                page: Math.max(1, page - 1),
                period,
              }),
              keep: KEPT.page,
              pageOf: 'failed',
              scroll: false,
            }}
          >
            <Icon bg="$sub" name="caret-left" size="16px" />
          </Center>
          {pageWindow(page, pages).map((n) => (
            <Center
              key={n}
              {...PAGE}
              as={Link}
              color={n === page ? '$primary' : '$textDefault'}
              props={{
                'aria-current': n === page ? 'page' : undefined,
                href: monitorHref(monitorId, { failedOnly, page: n, period }),
                keep: KEPT.page,
                pageOf: 'failed',
                scroll: false,
              }}
              selectors={{ '&[aria-current=page]': { bg: '$primarySubtle' } }}
              textDecoration="none"
            >
              <Text typography="devup24Body14Medium">{n}</Text>
            </Center>
          ))}
          <Center
            {...PAGE}
            aria-disabled={page === pages}
            aria-label="다음 쪽"
            as={Link}
            props={{
              href: monitorHref(monitorId, {
                failedOnly,
                page: Math.min(pages, page + 1),
                period,
              }),
              keep: KEPT.page,
              pageOf: 'failed',
              scroll: false,
            }}
          >
            <Icon bg="$sub" name="caret-right" size="16px" />
          </Center>
        </Flex>
      )}
    </VStack>
  )
}
