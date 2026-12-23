import { Box, Text, VStack } from '@devup-ui/react'

import { PublicFooter } from '@/components/public-status/PublicFooter'
import { PublicHeader } from '@/components/public-status/PublicHeader'
import { PublicStatusView } from '@/components/public-status/PublicStatusView'
import type { PublicPage } from '@/lib/public-status'

/**
 * 미리보기 (저장 전) of 08-2 (11:17869, 명세 11:20658): the public page at 1440 drawn into
 * 420px, sticky while the form scrolls. It changes as the form does; only [저장] publishes.
 */
export function EditorPreview({ page }: { page: PublicPage | null }) {
  return (
    <VStack
      alignSelf="flex-start"
      display={['none', null, null, 'flex']}
      flexShrink="0"
      gap="8px"
      pos="sticky"
      top="24px"
      w="420px"
    >
      <Text color="$sub" typography="devup24Caption12SemiBold">
        미리보기 (저장 전)
      </Text>
      <Box
        aria-hidden
        bg="$canvas"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        h="640px"
        inert
        overflow="hidden"
        pos="relative"
        w="420px"
      >
        {page ? (
          <Box
            left="0"
            pos="absolute"
            top="0"
            transform="scale(0.29167)"
            transformOrigin="top left"
            w="1440px"
          >
            <VStack alignItems="center" bg="$canvas" minH="100dvh">
              <PublicHeader
                logoAlt={page.logoAlt}
                logoUrl={page.logoUrl}
                title={page.title}
              />
              <VStack
                flex="1"
                gap="32px"
                maxW="912px"
                pb="56px"
                pt="48px"
                px="16px"
                w="100%"
              >
                <PublicStatusView page={page} />
              </VStack>
              <PublicFooter footer={page.footer} poweredBy={page.poweredBy} />
            </VStack>
          </Box>
        ) : (
          <Text color="$sub" p="24px" typography="devup24Body14Regular">
            미리보기를 불러오지 못했습니다.
          </Text>
        )}
      </Box>
      <Text
        color="$sub"
        typography="devup24Caption12Regular"
        wordBreak="keep-all"
      >
        고칠 때마다 바로 바뀌고, [저장]을 눌러야 공개 화면에 반영됩니다.
      </Text>
    </VStack>
  )
}
