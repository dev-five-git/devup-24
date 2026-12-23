import { Box, Flex, Text, VStack } from '@devup-ui/react'

/**
 * 미리보기 (SCR-07-3 11:15461): how a Slack or 잔디 message will look — the outage in red and
 * the recovery in green, the same colours as the messages themselves.
 */
export function MessagePreview({ when, zone }: { when: string; zone: string }) {
  const samples: { bar: 'down' | 'up'; lines: string[]; title: string }[] = [
    {
      bar: 'down',
      lines: [`${when} (${zone})`, '응답 코드 503'],
      title: '[장애] 고객 이름 · 감시 대상 이름',
    },
    {
      bar: 'up',
      lines: [`${when} (${zone}) · 지속 18분`],
      title: '[회복] 고객 이름 · 감시 대상 이름',
    },
  ]
  return (
    <VStack
      aria-label="메시지 미리보기"
      as="section"
      flexShrink="0"
      gap="8px"
      w={['100%', null, null, '300px']}
    >
      <Text color="$sub" typography="devup24Caption12SemiBold">
        미리보기
      </Text>
      {samples.map((s) => (
        <Flex key={s.title} bg="$subtle" borderRadius="8px" overflow="hidden">
          {/* $token resolves only in literals, so the colour is picked in place. */}
          <Box
            alignSelf="stretch"
            bg={{ down: '$statusDownBar', up: '$statusUpBar' }[s.bar]}
            flexShrink="0"
            w="4px"
          />
          <VStack flex="1" gap="6px" px="14px" py="12px">
            <Text color="$title" typography="devup24Body14SemiBold">
              {s.title}
            </Text>
            {s.lines.map((l) => (
              <Text
                key={l}
                color="$textDefault"
                typography="devup24Caption12Regular"
              >
                {l}
              </Text>
            ))}
            <Flex gap="12px">
              <Text color="$link" typography="devup24Caption12SemiBold">
                상세 보기
              </Text>
              <Text color="$link" typography="devup24Caption12SemiBold">
                상태 페이지
              </Text>
            </Flex>
          </VStack>
        </Flex>
      ))}
    </VStack>
  )
}
