import { Flex, Text, VStack } from '@devup-ui/react'

import { TextLink } from '@/components/common/TextLink'

const STEPS = [
  '1. Developer Console에서 앱을 만들고 Client ID·Secret을 받습니다',
  '2. 서비스 계정과 Private Key를 받고, bot 권한을 켭니다',
  '3. 봇을 만들고 알림 받을 채널에 초대합니다',
]

/** 준비할 것 (07-4 31:45957): what to make in 네이버웍스 first, and its own guide. */
export function NaverWorksGuide() {
  return (
    <VStack
      alignItems="flex-start"
      bg="$subtle"
      borderRadius="8px"
      gap="6px"
      px="16px"
      py="12px"
    >
      <Text color="$title" typography="devup24Body14SemiBold">
        준비할 것
      </Text>
      <VStack as="ol" gap="6px" listStyle="none" m="0" p="0">
        {STEPS.map((step) => (
          <Text
            key={step}
            as="li"
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {step}
          </Text>
        ))}
      </VStack>
      {/* 44 high to press under 1024 and 32 over it, in the 20 of its line (검수 12/23 02:40). */}
      <Flex mx="-2px" my={['-12px', null, null, '-6px']}>
        <TextLink
          external
          href="https://developers.worksmobile.com/kr/docs/developer-console"
          size="touch"
        >
          만드는 법 자세히 보기
        </TextLink>
      </Flex>
    </VStack>
  )
}
