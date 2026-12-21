import { Flex, Text, VStack } from '@devup-ui/react'

import { Checkbox } from '@/components/common/Checkbox'
import { TextLink } from '@/components/common/TextLink'

import { FormCard } from './FormCard'

export interface ChannelChoice {
  id: number
  name: string
  isDefault: boolean
}

/**
 * 알림 받을 곳 (SCR-05-2 4:4311): every channel with the default ones checked for a new
 * monitor, the saved ones when editing (명세 11:23384); a new channel opens in another tab so
 * nothing typed here is lost.
 */
export function ChannelFields({
  channels,
  checked,
  editing = false,
}: {
  channels: ChannelChoice[]
  checked: string[]
  editing?: boolean
}) {
  const description = editing
    ? '체크한 채널로 알림을 보냅니다.'
    : '기본 채널이 미리 골라져 있습니다.'
  return (
    <FormCard
      description={channels.length ? description : undefined}
      title="알림 받을 곳"
    >
      <VStack gap="4px">
        {channels.length === 0 && (
          <Text color="$sub" typography="devup24Body14Regular">
            아직 알림 채널이 없습니다.
          </Text>
        )}
        {channels.map((c) => (
          <Checkbox
            key={c.id}
            defaultChecked={checked.includes(String(c.id))}
            label={c.isDefault ? `${c.name} (기본)` : c.name}
            name="channelIds"
            value={String(c.id)}
          />
        ))}
      </VStack>
      <Flex>
        <TextLink
          external
          href="/channels/new"
          icon="plus"
          iconPosition="start"
        >
          알림 채널 새로 만들기
        </TextLink>
      </Flex>
    </FormCard>
  )
}
