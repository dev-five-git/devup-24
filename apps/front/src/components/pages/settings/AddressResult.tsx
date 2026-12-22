import { Flex, Text, VStack } from '@devup-ui/react'

import type { AddressCheck } from '@/actions/settings-state'
import { Icon } from '@/components/common/Icon'
import { zonedParts } from '@/lib/timezone'

/** 연결 확인 결과: 닿음 (13-7 31:36283), 닿지 않음 (13-7-3), 다른 서버 (13-7-4). */
export function AddressResult({
  check,
  timezone,
}: {
  check: AddressCheck
  timezone: string
}) {
  const ok = check.result === 'reachable'
  const at = zonedParts(timezone, new Date(check.checkedAt))
  const pad = (n: number) => String(n).padStart(2, '0')
  const { note, text } = {
    otherServer: {
      note: '이 주소가 이 서버를 가리키는지 확인해 주세요. 설치 번호가 다릅니다.',
      text: '다른 Devup24 서버가 응답했습니다',
    },
    reachable: {
      note: null,
      text: `닿습니다 · ${pad(at.hour)}:${pad(at.minute)} 확인`,
    },
    unreachable: {
      note: '서버가 자기 공개 주소로 나가지 못하는 망일 수 있어 바깥에서는 열릴 수 있습니다. 저장은 됩니다.',
      text: '이 서버에서는 이 주소에 닿지 않습니다',
    },
  }[check.result]
  return (
    <VStack gap="2px">
      <Flex alignItems="center" gap="6px">
        <Icon
          bg={ok ? '$statusUpFg' : '$statusDownFg'}
          name={ok ? 'check-circle-fill' : 'warning-circle-fill'}
          size="16px"
        />
        <Text
          color={ok ? '$statusUpFg' : '$statusDownFg'}
          typography="devup24Body14Medium"
          wordBreak="keep-all"
        >
          {text}
        </Text>
      </Flex>
      {note && (
        <Text
          color="$sub"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {note}
        </Text>
      )}
    </VStack>
  )
}
