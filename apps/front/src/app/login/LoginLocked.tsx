import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { RemainingTime } from '@/components/common/RemainingTime'

import { ForgotPassword } from './ForgotPassword'

export interface LoginLockedProps {
  minutes: number
  resetCommand: string
  /** Where the command is typed: '관리자 권한 명령 프롬프트' on Windows, else the server. */
  shell?: string | null
  username?: string
}

/** SCR-02-3 5번 틀려 잠겼을 때 (Figma 11:1186). */
export function LoginLocked({
  minutes,
  resetCommand,
  shell,
  username,
}: LoginLockedProps) {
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
          로그인이 잠겼습니다
        </Text>
        <Text
          color="$sub"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          비밀번호를 5번 틀려 15분 동안 로그인을 막았습니다.
        </Text>
      </VStack>
      <RemainingTime minutes={minutes} />
      <Flex bg="$subtle" borderRadius="8px" gap="8px" px="16px" py="12px">
        <Icon bg="$sub" name="info" size="16px" />
        <VStack alignItems="flex-start" flex="1" gap="4px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            급하면 서버에서 비밀번호를 다시 정해 바로 로그인할 수 있습니다.
          </Text>
          <ForgotPassword
            icon="caret-right"
            label="방법 보기"
            resetCommand={resetCommand}
            shell={shell}
            size="md"
            username={username}
          />
        </VStack>
      </Flex>
    </>
  )
}
