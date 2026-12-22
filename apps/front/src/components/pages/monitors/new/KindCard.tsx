import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { TextLink } from '@/components/common/TextLink'
import type { KINDS } from '@/components/monitor-form/kinds'
import { withBase } from '@/lib/base-path'

/** README 'Ping 권한': how to let this server send Ping, per install. */
export const PING_HELP = 'https://github.com/dev-five-git/devup-24#ping-권한'

/**
 * One kind on 감시 종류 고르기 (SCR-05 11:11614): a radio in a card. Picked, it draws a purple
 * 2px border, a tinted face and a filled circle; arrow keys move between kinds (명세 11:13604).
 */
export function KindCard({
  item,
  checked,
  disabled = false,
}: {
  item: (typeof KINDS)[number]
  checked: boolean
  /** This server cannot run it: greyed out, '이 서버에서는 쓸 수 없음 · 설정 방법' (명세 11:13604). */
  disabled?: boolean
}) {
  return (
    <Flex
      as="label"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      cursor="pointer"
      gap="12px"
      p="16px"
      selectors={{
        '&:has(input:disabled)': { bg: '$subtle', cursor: 'not-allowed' },
        '&:has(input:disabled) > *:not(:has(a))': { opacity: 0.5 },
        '&:has(input:checked)': {
          bg: '$primarySubtle',
          border: 'solid 2px $primary',
          p: '15px',
        },
        '&:has(input:focus-visible)': {
          outline: '2px solid $ring',
          outlineOffset: '2px',
        },
        '&:hover:not(:has(input:checked)):not(:has(input:disabled))': {
          bg: '$subtle',
        },
      }}
    >
      <Box
        as="input"
        clipPath="inset(50%)"
        defaultChecked={checked && !disabled}
        disabled={disabled}
        h="1px"
        name="kind"
        overflow="hidden"
        pos="absolute"
        type="radio"
        value={item.kind}
        w="1px"
      />
      <Center
        bg="$subtle"
        borderRadius="8px"
        boxSize="40px"
        flexShrink="0"
        selectors={{ 'label:has(input:checked) &': { bg: '$surface' } }}
      >
        <Box
          bg="$textDefault"
          boxSize="20px"
          maskImage={`url(${withBase('/icons/')}${item.icon}.svg)`}
          maskPos="center"
          maskRepeat="no-repeat"
          maskSize="contain"
          selectors={{ 'label:has(input:checked) &': { bg: '$primary' } }}
        />
      </Center>
      <VStack flex="1" gap="2px" minW="0">
        <Text color="$title" typography="devup24Body14SemiBold">
          {item.title}
        </Text>
        {disabled ? (
          <Flex alignItems="center" flexWrap="wrap" gap="4px">
            <Text color="$sub" typography="devup24Caption12Regular">
              이 서버에서는 쓸 수 없음 ·
            </Text>
            <TextLink external href={PING_HELP} size="sm">
              설정 방법
            </TextLink>
          </Flex>
        ) : (
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            wordBreak="keep-all"
          >
            {item.description}
          </Text>
        )}
      </VStack>
      <Box
        aria-hidden
        bg="$surface"
        border="solid 1.5px $strong"
        borderRadius="10px"
        boxSize="20px"
        flexShrink="0"
        selectors={{
          'label:has(input:checked) &': { border: 'solid 6px $primary' },
        }}
      />
    </Flex>
  )
}
