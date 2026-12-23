import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { TextLink } from '@/components/common/TextLink'

import { UnpublishedBadge } from './UnpublishedBadge'

/**
 * Top of 08-2 (11:17869, 11:19865): ‹ 상태 페이지, the page's title and [공개 화면 열기 ↗], or 게시 안 함
 * of one that opens nowhere (08-8-2 100:42635).
 */
export function EditorHeader({
  title,
  path,
  published,
}: {
  title: string
  path: string
  published: boolean
}) {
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
      {published ? (
        <Flex alignItems="center" gap="12px">
          <Text as="h2" color="$title" m="0" typography="devup24Heading24Bold">
            {title}
          </Text>
          <Box flex="1" />
          <Button
            external
            href={path}
            icon="arrow-up-right"
            variant="secondary"
          >
            공개 화면 열기
          </Button>
        </Flex>
      ) : (
        <Flex
          alignItems={['flex-start', null, 'center']}
          flexDirection={['column', null, 'row']}
          gap={['8px', null, '12px']}
        >
          <Text as="h2" color="$title" m="0" typography="devup24Heading24Bold">
            {title}
          </Text>
          <UnpublishedBadge />
        </Flex>
      )}
    </VStack>
  )
}
