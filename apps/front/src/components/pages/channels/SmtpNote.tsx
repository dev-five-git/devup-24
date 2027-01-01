import { Flex, Text } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { Notice } from '@/components/common/Notice'
import { TextLink } from '@/components/common/TextLink'
import type { SmtpSummary } from '@/lib/channels'

/**
 * 보내는 메일 서버 (07-3-2 11:15847, 07-3-3 11:23391): with none yet, a warning and [메일 서버
 * 정하기], which goes under the text below 768 (141:10683); with one, its address and [설정에서
 * 바꾸기].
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
    <Notice
      action={
        <Button onClick={onSetUp} size="sm" touch variant="secondary">
          메일 서버 정하기
        </Button>
      }
      title="메일 서버가 아직 없습니다"
      tone="warning"
    >
      메일을 보내려면 메일 서버(SMTP)를 먼저 정해야 합니다. 한 번 정하면 모든
      메일 채널이 함께 씁니다.
    </Notice>
  )
}
