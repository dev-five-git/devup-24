import { Text, VStack } from '@devup-ui/react'

export interface StatCardProps {
  label: string
  value: string
  /** The second line under the value, e.g. "소요 12분 · “백업 완료”". */
  sub?: string
  /** 24시간 가용률 during an outage. */
  danger?: boolean
}

/** One number of 감시 상세 (SCR-04 4:3905, 04-3 11:10435); a row stretches its cards to one height. */
export function StatCard({ label, value, sub, danger = false }: StatCardProps) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      flex="1"
      gap="6px"
      minW="0"
      px="20px"
      py="16px"
    >
      <Text
        color="$textDefault"
        typography="devup24Body14Medium"
        whiteSpace="pre"
      >
        {label}
      </Text>
      <Text
        color={danger ? '$statusDownFg' : '$title'}
        typography="devup24Number28Bold"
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
          whiteSpace="nowrap"
        >
          {sub}
        </Text>
      )}
    </VStack>
  )
}
