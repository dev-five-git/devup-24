import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { TextLink } from '@/components/common/TextLink'

/** Top of 08-2 (11:17869, 11:19865): ‹ 상태 페이지, the page's title and [공개 화면 열기 ↗]. */
export function EditorHeader({ title, path }: { title: string; path: string }) {
  return (
    <VStack gap="8px">
      <Flex alignItems="center" h="32px">
        <TextLink
          href="/status-pages"
          icon="caret-left"
          iconPosition="start"
          size="md"
        >
          상태 페이지
        </TextLink>
      </Flex>
      <Flex alignItems="center" gap="12px">
        <Text as="h2" color="$title" m="0" typography="devup24Heading24Bold">
          {title}
        </Text>
        <Box flex="1" />
        <Button external href={path} icon="arrow-up-right" variant="secondary">
          공개 화면 열기
        </Button>
      </Flex>
    </VStack>
  )
}
