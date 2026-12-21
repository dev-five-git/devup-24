import { Box, Flex } from '@devup-ui/react'

import { VisuallyHidden } from '@/components/common/VisuallyHidden'

export interface RecentCheck {
  ok: boolean
  checkedAt: string
}

export const SLOTS = 30

/** 최근 30회 확인: oldest on the left; empty slots until 30 checks exist. */
export function RecentBars({ recent }: { recent: RecentCheck[] }) {
  const checks = recent.slice(-SLOTS)
  const empty = SLOTS - checks.length
  const failed = checks.filter((c) => !c.ok).length
  return (
    <Flex alignItems="center" gap="2px">
      <VisuallyHidden>{`최근 ${checks.length}회 중 ${failed}회 실패`}</VisuallyHidden>
      {Array.from({ length: empty }, (_, i) => (
        <Box
          key={`e${i}`}
          aria-hidden
          bg="$statusEmptyBar"
          borderRadius="1px"
          h="24px"
          w="4px"
        />
      ))}
      {checks.map((check) => (
        <Box
          key={check.checkedAt}
          aria-hidden
          bg={check.ok ? '$statusUpBar' : '$statusDownBar'}
          borderRadius="1px"
          h="24px"
          w="4px"
        />
      ))}
    </Flex>
  )
}
