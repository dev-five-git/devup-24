import { Text, VStack } from '@devup-ui/react'

export interface StatCardProps {
  label: string
  value: string
  /** The second line under the value, e.g. "소요 12분 · “백업 완료”". */
  sub?: string
  /** 24시간 가용률 during an outage. */
  danger?: boolean
  /** A fixed sentence (유예 끝) wraps on Mobile 360; a job's own message stays one line. */
  subWraps?: boolean
}

/** One number of 감시 상세 (SCR-04 4:3905, 04-3 11:10435); a row stretches its cards to one height. */
export function StatCard({
  label,
  value,
  sub,
  danger = false,
  subWraps = false,
}: StatCardProps) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      flex="1"
      gap={['4px', null, null, null, '6px']}
      minW="0"
      px={['14px', null, null, null, '20px']}
      py={['12px', null, null, null, '16px']}
    >
      {/* Mobile 360 draws the smaller card of 04-M (11:11364). */}
      <Text
        color="$textDefault"
        // Caption12Medium on Mobile 360, Body14Medium on PC.
        typography="devup24StatLabel"
        whiteSpace="pre"
      >
        {label}
      </Text>
      <Text
        color={danger ? '$statusDownFg' : '$title'}
        // Number20Bold on Mobile 360, Number28Bold on PC.
        typography="devup24StatValue"
        whiteSpace="pre"
      >
        {value}
      </Text>
      {sub && (
        <Text
          color="$sub"
          overflow="hidden"
          textOverflow="ellipsis"
          typography="devup24Caption12Medium"
          whiteSpace={subWraps ? 'normal' : 'nowrap'}
          wordBreak="keep-all"
        >
          {sub}
        </Text>
      )}
    </VStack>
  )
}
