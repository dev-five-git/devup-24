import { Center, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { AddForCustomer } from '@/components/customers/AddForCustomer'
import type { Customer } from '@/lib/customer'

const STEPS = [
  { detail: '웹사이트·API·서버·배치 작업', title: '감시 대상 추가' },
  { detail: 'Slack·잔디·메일·웹훅', title: '알림 채널 연결' },
  { detail: '고객에게 보여 줄 공개 화면', title: '상태 페이지 만들기' },
]

/** 시작 안내 (Figma 11:2135): SCR-03-2, nothing is monitored yet. */
export function GettingStarted({
  customers,
}: {
  /** 전체 보기: [첫 감시 대상 추가] asks which customer first. */
  customers: Customer[] | null
}) {
  return (
    <VStack
      alignItems="center"
      aria-labelledby="getting-started"
      as="section"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="32px"
      px={['24px', '48px']}
      py="56px"
      w="100%"
    >
      <Center bg="$primarySubtle" borderRadius="36px" boxSize="72px">
        <Icon bg="$primary" name="heartbeat" size="36px" />
      </Center>
      <VStack alignItems="center" gap="8px">
        <Text
          as="h2"
          color="$title"
          id="getting-started"
          m="0"
          typography="devup24Heading20SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          아직 감시하는 대상이 없습니다
        </Text>
        <Text
          color="$sub"
          textAlign="center"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          웹사이트·서버·예약 작업을 등록하면 문제가 생길 때 바로 알려 드립니다.
        </Text>
      </VStack>
      {/* Side by side from 1280, where all three fit; one above the other before (하린 12/23). */}
      <Flex
        as="ol"
        flexDirection={['column', null, null, null, 'row']}
        gap="16px"
        listStyle="none"
        m="0"
        maxW={['400px', null, null, null, '872px']}
        p="0"
        w="100%"
      >
        {STEPS.map((step, i) => (
          <Flex
            key={step.title}
            alignItems="center"
            as="li"
            bg="$subtle"
            borderRadius="12px"
            gap="12px"
            px="20px"
            py="16px"
            w={['100%', null, null, null, '280px']}
          >
            <Center
              bg="$surface"
              border="solid 1px $strong"
              borderRadius="14px"
              boxSize="28px"
            >
              <Text
                color="$title"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
              >
                {i + 1}
              </Text>
            </Center>
            <VStack flex="1" gap="2px">
              <Text
                color="$title"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
                wordBreak="keep-all"
              >
                {step.title}
              </Text>
              <Text
                color="$sub"
                typography="devup24Caption12Regular"
                whiteSpace="pre"
                wordBreak="keep-all"
              >
                {step.detail}
              </Text>
            </VStack>
          </Flex>
        ))}
      </Flex>
      {/* Under 600 one above the other, as wide as the card lets them (하린 12/23). */}
      <Flex
        flexDirection={['column', 'row']}
        gap={['8px', '12px']}
        w={['100%', 'auto']}
      >
        <AddForCustomer ask={customers} href="/monitors/new" wide>
          첫 감시 대상 추가
        </AddForCustomer>
        <Button href="/channels" icon="bell" variant="secondary" wide>
          알림 채널 연결
        </Button>
      </Flex>
    </VStack>
  )
}
