import { Flex, Text, VStack } from '@devup-ui/react'

import { CopyButton } from './CopyButton'

/** Whole minutes left until `lockedUntil`, at least 1 while locked. */
export function remainingMinutes(
  lockedUntil: string,
  now = Date.now(),
): number {
  return Math.max(
    1,
    Math.ceil((new Date(lockedUntil).getTime() - now) / 60_000),
  )
}

export interface SetupLockedProps {
  minutes: number
  command: string
}

/** SCR-01-3 코드를 5번 틀려 잠겼을 때 (Figma 11:959). */
export function SetupLocked({ minutes, command }: SetupLockedProps) {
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
      <VStack
        alignItems="center"
        bg="$subtle"
        borderRadius="12px"
        gap="4px"
        px="20px"
        py="16px"
      >
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Caption12Medium"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          남은 시간
        </Text>
        <Text
          color="$title"
          overflowWrap="break-word"
          typography="devup24Number28Bold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          {`${minutes}분`}
        </Text>
      </VStack>
      <VStack gap="8px">
        <Text
          color="$textDefault"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          코드를 찾을 수 없으면 서버에서 아래 명령으로 새 코드를 만들 수
          있습니다.
        </Text>
        <Flex alignItems="center" gap="8px">
          <Flex
            alignItems="center"
            bg="$subtle"
            border="solid 1px $borderDefault"
            borderRadius="8px"
            flex="1"
            minW="0"
            px="12px"
            py="10px"
          >
            <Text
              as="code"
              color="$title"
              flex="1"
              typography="devup24Body14Medium"
            >
              {command}
            </Text>
          </Flex>
          <CopyButton text={command} />
        </Flex>
      </VStack>
    </>
  )
}
