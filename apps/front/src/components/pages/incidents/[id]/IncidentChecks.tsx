import { Box, Text } from '@devup-ui/react'

import { CheckNote } from '@/components/checks/CheckNote'
import { CheckText } from '@/components/checks/CheckText'
import { ReceivedBelow } from '@/components/checks/ReceivedBelow'
import { ReceivedRow } from '@/components/checks/ReceivedRow'
import { ListCard } from '@/components/common/ListCard'
import { ClosedMark, ResultMark } from '@/components/common/ResultMark'
import { ToneBadge } from '@/components/common/ToneBadge'
import {
  type CheckLine,
  checkText,
  CLOSED,
  type Closer,
  rowTime,
} from '@/lib/incident-text'
import { latencyLabel } from '@/lib/rowText'

import { DetailTable } from './DetailTable'

export interface IncidentCheckRow extends CheckLine {
  checkedAt: string
  latencyMs?: number | null
  skipped?: number | null
  /** The start of what came, when its text or JSON value was not as expected. */
  received?: string | null
}

const COLUMNS = [
  { label: '시각', w: '140px' },
  { label: '결과', w: '120px' },
  { label: '응답 시간', w: '120px' },
  { label: '내용' },
]

/**
 * 확인 기록 (SCR-06-2 11:14187): the last success before the outage, the failures that
 * confirmed it, and the successes that ended it; the turning rows (→ 장애 시작, → 회복) are
 * darker. A long outage shows how many checks lie between its two ends. One that a pause or a
 * 점검 closed ends with that (06-5 49:47479, 06-6 66:61812).
 */
export function IncidentChecks({
  checks,
  startedAt,
  closed,
  timezone,
}: {
  checks: IncidentCheckRow[]
  startedAt: string
  /** What closed it without a recovery, and when. */
  closed?: { by: Closer; at: string } | null
  timezone: string
}) {
  return (
    <DetailTable
      cards={[
        ...checks.map((c) =>
          c.skipped ? (
            <Box key={`gap-${c.checkedAt}`} as="li" py="4px" textAlign="center">
              <Text color="$sub" typography="devup24Caption12Medium">
                {`이 사이 확인 ${c.skipped}번은 생략했습니다`}
              </Text>
            </Box>
          ) : (
            // 1줄 시각 and 결과, 2줄 응답 시간, 3줄 내용 (명세 32:26393); a failure without an
            // answer has no 응답 시간 line (검수 03:19: a line with no value only makes the card
            // longer).
            <Box key={c.checkedAt} as="li">
              <ListCard
                badge={<ResultMark ok={c.ok} />}
                more={
                  c.valueChange ? (
                    <ToneBadge tone="warning">값 바뀜</ToneBadge>
                  ) : (
                    typeof c.received === 'string' && (
                      <ReceivedBelow received={c.received} />
                    )
                  )
                }
                note={
                  c.valueChange ? (
                    checkText(c).text
                  ) : (
                    <CheckNote {...checkText(c)} />
                  )
                }
                sub={
                  c.ok || c.latencyMs != null
                    ? `응답 시간 ${latencyLabel(c.latencyMs ?? null)}`
                    : undefined
                }
                title={rowTime(c.checkedAt, startedAt, timezone)}
              />
            </Box>
          ),
        ),
        closed && (
          <Box key="closed" as="li">
            <ListCard
              badge={<ClosedMark closer={closed.by} />}
              note={CLOSED[closed.by].note}
              title={rowTime(closed.at, startedAt, timezone)}
            />
          </Box>
        ),
      ]}
      columns={COLUMNS}
      empty={
        checks.length === 0 &&
        !closed && (
          <Text
            color="$sub"
            display="block"
            px="24px"
            py="20px"
            textAlign="center"
            typography="devup24Body14Regular"
          >
            남아 있는 확인 기록이 없습니다.
          </Text>
        )
      }
      title="확인 기록"
    >
      {checks.map((c) => {
        const strong = c.phase === 'started' || c.phase === 'recovered'
        const cells = (
          <>
            <Box as="td" p="0" pl="24px">
              <Text
                color="$textDefault"
                typography="devup24Body14Regular"
                whiteSpace="pre"
              >
                {rowTime(c.checkedAt, startedAt, timezone)}
              </Text>
            </Box>
            <Box as="td" p="0" pl="12px">
              <ResultMark ok={c.ok} />
            </Box>
            <Box as="td" p="0" pl="12px">
              <Text
                color="$textDefault"
                typography="devup24Body14Regular"
                whiteSpace="pre"
              >
                {/* Also of a failure that was an answer (유진 12/23 03:24). */}
                {latencyLabel(c.latencyMs ?? null)}
              </Text>
            </Box>
          </>
        )
        if (typeof c.received === 'string')
          return (
            <ReceivedRow
              key={c.checkedAt}
              columns={COLUMNS.length}
              line="top"
              received={c.received}
              side="24px"
              strong={strong}
              {...checkText(c)}
            >
              {cells}
            </ReceivedRow>
          )
        return c.skipped ? (
          // 생략 줄 (명세 11:14797): the table's width, 40 high, subtle, centred caption.
          <Box
            key={`gap-${c.checkedAt}`}
            as="tr"
            bg="$subtle"
            borderTop="solid 1px $borderDefault"
            h="40px"
          >
            <Box as="td" colSpan={COLUMNS.length} p="0" textAlign="center">
              <Text color="$sub" typography="devup24Caption12Medium">
                {`이 사이 확인 ${c.skipped}번은 생략했습니다`}
              </Text>
            </Box>
          </Box>
        ) : (
          <Box
            key={c.checkedAt}
            as="tr"
            borderTop="solid 1px $borderDefault"
            h="44px"
          >
            {cells}
            <Box as="td" p="0" pl="12px" pr="24px">
              <CheckText
                strong={strong}
                {...checkText(c)}
                valueChanged={Boolean(c.valueChange)}
              />
            </Box>
          </Box>
        )
      })}
      {closed && (
        <Box as="tr" borderTop="solid 1px $borderDefault" h="44px">
          <Box as="td" p="0" pl="24px">
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              whiteSpace="pre"
            >
              {rowTime(closed.at, startedAt, timezone)}
            </Text>
          </Box>
          <Box as="td" p="0" pl="12px">
            <ClosedMark closer={closed.by} />
          </Box>
          <Box as="td" p="0" pl="12px">
            <Text color="$textDefault" typography="devup24Body14Regular">
              -
            </Text>
          </Box>
          <Box as="td" p="0" pl="12px" pr="24px">
            <Text
              color="$title"
              typography="devup24Body14Regular"
              whiteSpace="nowrap"
            >
              {CLOSED[closed.by].note}
            </Text>
          </Box>
        </Box>
      )}
    </DetailTable>
  )
}
