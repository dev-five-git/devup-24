import { Text, VStack } from '@devup-ui/react'

import { CopyField } from '@/components/common/CopyField'
import { RemainingTime } from '@/components/common/RemainingTime'

export interface SetupLockedProps {
  /** How long it still is. */
  ms: number
  command: string
  /** Where the command is typed: '관리자 권한 명령 프롬프트' on Windows, else the server. */
  shell?: string | null
}

/** SCR-01-3 코드를 5번 틀려 잠겼을 때 (Figma 11:959). */
export function SetupLocked({ ms, command, shell }: SetupLockedProps) {
  return (
    <>
      <VStack gap="8px">
        <Text
          as="h1"
          color="$title"
          m="0"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Heading24Bold"
          wordBreak="keep-all"
        >
          잠시 후 다시 시도해 주세요
        </Text>
        <Text
          color="$sub"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          설치 확인 코드를 5번 틀려 10분 동안 입력을 막았습니다.
        </Text>
      </VStack>
      <RemainingTime ms={ms} />
      <VStack gap="8px">
        <Text
          color="$textDefault"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {`코드를 찾을 수 없으면 ${shell ?? '서버'}에서 아래 명령으로 새 코드를 만들 수 있습니다.`}
        </Text>
        <CopyField command={command} />
      </VStack>
    </>
  )
}
