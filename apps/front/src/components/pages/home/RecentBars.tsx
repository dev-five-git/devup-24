import { Box, Flex } from '@devup-ui/react'

import type { MonitorStatus } from '@/components/common/StatusBadge'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'

export interface RecentCheck {
  ok: boolean
  checkedAt: string
  /** Monitor status right after the check; null on checks recorded before it was kept. */
  status?: MonitorStatus | null
}

/**
 * Bar colour (명세, 하린 2026-12-21): a failure before the monitor is confirmed down is
 * status/pending/bar, from the confirmed outage on status/down/bar; checks in maintenance
 * are status/maintenance/bar. Older checks without a status keep the down colour.
 */
export function barTone({
  ok,
  status,
}: RecentCheck): 'up' | 'pending' | 'down' | 'maintenance' {
  if (status === 'maintenance') return 'maintenance'
  if (ok) return 'up'
  return status === 'pending' ? 'pending' : 'down'
}

export const SLOTS = 30

export interface RecentBarsProps {
  recent: RecentCheck[]
  /** Card of Mobile 360 (11:8155): 6px bars spread across the card. */
  wide?: boolean
}

/** 최근 30회 확인: oldest on the left; empty slots until 30 checks exist. */
export function RecentBars({ recent, wide = false }: RecentBarsProps) {
  const checks = recent.slice(-SLOTS)
  const empty = SLOTS - checks.length
  const failed = checks.filter((c) => !c.ok).length
  return (
    <Flex
      alignItems="center"
      gap="2px"
      justifyContent={wide ? 'space-between' : undefined}
    >
      <VisuallyHidden>{`최근 ${checks.length}회 중 ${failed}회 실패`}</VisuallyHidden>
      {Array.from({ length: empty }, (_, i) => (
        <Box
          key={`e${i}`}
          aria-hidden
          bg="$statusEmptyBar"
          borderRadius="1px"
          h="24px"
          w={wide ? '6px' : '4px'}
        />
      ))}
      {checks.map((check) => (
        <Box
          key={check.checkedAt}
          aria-hidden
          bg={
            {
              down: '$statusDownBar',
              maintenance: '$statusMaintenanceBar',
              pending: '$statusPendingBar',
              up: '$statusUpBar',
            }[barTone(check)]
          }
          borderRadius="1px"
          h="24px"
          w={wide ? '6px' : '4px'}
        />
      ))}
    </Flex>
  )
}
