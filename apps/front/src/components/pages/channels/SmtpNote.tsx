import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { TextLink } from '@/components/common/TextLink'
import type { SmtpSummary } from '@/lib/channels'

/**
 * 보내는 메일 서버 (07-3-2 11:15847, 07-3-3 11:23391): with none yet, a warning and [메일 서버
 * 정하기]; with one, its address and [설정에서 바꾸기].
 */
export function SmtpNote({
  smtp,
  onSetUp,
}: {
  smtp: SmtpSummary | null
  onSetUp: () => void
}) {
  if (smtp)
    return (
      <Flex alignItems="center" gap="8px">
        <Icon bg="$sub" name="envelope-simple" size="16px" />
        <Text color="$sub" typography="devup24Body14Regular">
          {`보내는 메일 서버: ${smtp.host}:${smtp.port}`}
        </Text>
        <TextLink href="/settings" icon="arrow-up-right" size="md">
          설정에서 바꾸기
        </TextLink>
      </Flex>
    )
  return (
    <Flex
      alignItems="center"
      bg="$statusPendingBg"
      border="solid 1px $statusPendingFg"
      borderRadius="8px"
      gap="10px"
      px="16px"
      py="12px"
    >
      <Icon bg="$statusPendingFg" name="warning-fill" size="20px" />
      <VStack flex="1" gap="2px">
        <Text color="$statusPendingFg" typography="devup24Body14SemiBold">
          메일 서버가 아직 없습니다
        </Text>
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          메일을 보내려면 메일 서버(SMTP)를 먼저 정해야 합니다. 한 번 정하면
          모든 메일 채널이 함께 씁니다.
        </Text>
      </VStack>
      <Button onClick={onSetUp} size="sm" tall="touch" variant="secondary">
        메일 서버 정하기
      </Button>
    </Flex>
  )
}
