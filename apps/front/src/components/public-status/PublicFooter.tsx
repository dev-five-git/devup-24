import { Flex, Image, Text, VStack } from '@devup-ui/react'

import { withBase } from '@/lib/base-path'

const OPEN_SOURCE = '·  공개 오픈소스'

/**
 * Bottom of the public page (4:2825): the page's 아래쪽 글 (문의처) and Powered by Devup24.
 * An unknown address shows only the latter (09-6-2 11:22843).
 */
export function PublicFooter({ footer }: { footer?: string | null }) {
  return (
    <VStack
      alignItems="center"
      as="footer"
      borderTop="solid 1px $borderDefault"
      gap="12px"
      pb="32px"
      pt="24px"
      px="16px"
      w="100%"
    >
      {footer && (
        <Text
          color="$textDefault"
          overflowWrap="break-word"
          textAlign="center"
          typography="devup24Body14Regular"
          whiteSpace="pre-wrap"
          wordBreak="keep-all"
        >
          {footer}
        </Text>
      )}
      <Flex alignItems="center" gap="8px">
        <Text color="$sub" typography="devup24Caption12Medium" whiteSpace="pre">
          Powered by
        </Text>
        <Image
          alt="Devup24"
          flexShrink="0"
          h="12.55px"
          src={withBase('/brand/devup24-wordmark.svg')}
          w="76.91px"
        />
        <Text color="$sub" typography="devup24Caption12Medium" whiteSpace="pre">
          {OPEN_SOURCE}
        </Text>
      </Flex>
    </VStack>
  )
}
