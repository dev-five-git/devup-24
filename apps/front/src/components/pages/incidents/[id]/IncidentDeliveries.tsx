import { Box, Text } from '@devup-ui/react'

import { ListCard } from '@/components/common/ListCard'
import { LoadFailed } from '@/components/common/LoadFailed'
import { ResultMark } from '@/components/common/ResultMark'
import { type DeliveryLine, deliveryText, rowTime } from '@/lib/incident-text'

import { DetailTable } from './DetailTable'

export interface DeliveryRow extends DeliveryLine {
  channelName?: string | null
  sentAt: string
}

const COLUMNS = [
  { label: '채널', w: '200px' },
  { label: '시각', w: '120px' },
  { label: '결과', w: '120px' },
  { label: '내용' },
]

/**
 * 보낸 알림 (SCR-06-2 11:14187): every send to every channel, a failed one with why and when
 * it goes again. Loaded on its own; when that fails only this card says so (06-4 11:14498).
 */
export function IncidentDeliveries({
  deliveries,
  monitorName,
  length,
  startedAt,
  timezone,
}: {
  /** null: could not be loaded. */
  deliveries: DeliveryRow[] | null
  monitorName: string
  /** "지속 4분", for the [회복] line. */
  length: string
  startedAt: string
  timezone: string
}) {
  const empty =
    deliveries === null ? (
      <LoadFailed
        description="장애 정보와 확인 기록은 그대로입니다. 이 칸만 다시 불러옵니다."
        title="알림 기록을 불러오지 못했습니다"
      />
    ) : deliveries.length === 0 ? (
      <Text
        color="$sub"
        display="block"
        px="24px"
        py="20px"
        textAlign="center"
        typography="devup24Body14Regular"
      >
        보낸 알림이 없습니다. 이 감시 대상에 고른 알림 채널이 없었습니다.
      </Text>
    ) : undefined
  return (
    <DetailTable
      cards={(deliveries ?? []).map((d, n) => (
        // 1줄 채널 and 결과, 2줄 시각, 3줄 내용 (명세 32:26393).
        <Box key={`${d.sentAt}-${n}`} as="li">
          <ListCard
            badge={<ResultMark ok={d.success} />}
            note={deliveryText(d, monitorName, length)}
            sub={rowTime(d.sentAt, startedAt, timezone)}
            title={d.channelName ?? '지운 채널'}
          />
        </Box>
      ))}
      columns={COLUMNS}
      empty={empty}
      title="보낸 알림"
    >
      {(deliveries ?? []).map((d, n) => (
        <Box
          key={`${d.sentAt}-${n}`}
          as="tr"
          borderTop="solid 1px $borderDefault"
          h="44px"
        >
          <Box as="td" p="0" pl="24px">
            <Text
              color="$title"
              display="block"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Body14Medium"
              whiteSpace="nowrap"
            >
              {d.channelName ?? '지운 채널'}
            </Text>
          </Box>
          <Box as="td" p="0" pl="12px">
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              whiteSpace="pre"
            >
              {rowTime(d.sentAt, startedAt, timezone)}
            </Text>
          </Box>
          <Box as="td" p="0" pl="12px">
            <ResultMark ok={d.success} />
          </Box>
          <Box as="td" p="0" pl="12px" pr="24px">
            <Text
              color="$textDefault"
              display="block"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Body14Regular"
              whiteSpace="nowrap"
            >
              {deliveryText(d, monitorName, length)}
            </Text>
          </Box>
        </Box>
      ))}
    </DetailTable>
  )
}
