import { VStack } from '@devup-ui/react'

import { ChartPanel } from './ChartPanel'
import { type Period } from './periods'
import { type DailyData, type RawPoint, ResponseChart } from './ResponseChart'
import { ResponseSwitch } from './ResponseSwitch'

export interface ResponseCardProps {
  monitorId: number
  period: Period
  /** No check has finished yet (SCR-04-4). */
  waiting: boolean
  raw: RawPoint[]
  daily: DailyData | null
  timezone: string
  now: Date
}

/**
 * 응답 시간 card (SCR-04 4:3905): the period tabs and the graph; a grey face stands in while
 * another period loads (명세 11:11605), and before the first check the graph place shows
 * 첫 확인을 기다리는 중 (04-4 11:9624).
 */
export function ResponseCard({
  monitorId,
  period,
  waiting,
  raw,
  daily,
  timezone,
  now,
}: ResponseCardProps) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap={['12px', null, null, null, '16px']}
      pb={['16px', null, null, null, '24px']}
      pt={['16px', null, null, null, '20px']}
      px={['16px', null, null, null, '24px']}
    >
      <ResponseSwitch monitorId={monitorId} period={period}>
        {waiting ? (
          <ChartPanel waiting />
        ) : (
          <ResponseChart
            daily={daily}
            now={now}
            period={period}
            raw={raw}
            timezone={timezone}
          />
        )}
      </ResponseSwitch>
    </VStack>
  )
}
