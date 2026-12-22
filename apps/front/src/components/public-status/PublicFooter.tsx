import { Flex, Image, Text, VStack } from '@devup-ui/react'

import { withBase } from '@/lib/base-path'
import { contactParts } from '@/lib/contacts'

const OPEN_SOURCE = '·  공개 오픈소스'

/**
 * Bottom of the public page (4:2825): the page's 아래쪽 글 (문의처), its addresses and numbers as
 * links, and Powered by Devup24 unless 아래쪽 표시 is off (08-6). An unknown address shows only the
 * latter (09-6-2 11:22843).
 */
export function PublicFooter({
  footer,
  poweredBy = true,
}: {
  footer?: string | null
  poweredBy?: boolean
}) {
  if (!footer && !poweredBy) return null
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
          {contactParts(footer).map(({ href, label, text }, i) =>
            href ? (
              // As the text around it, without a line under it (대표 12/22); 24 high to press,
              // without moving the lines of 20.
              <Text
                key={i}
                _focusVisible={{
                  outline: '2px solid $ring',
                  outlineOffset: '2px',
                }}
                _hover={{ color: '$link' }}
                aria-label={label}
                as="a"
                borderRadius="4px"
                color="inherit"
                display="inline-block"
                href={href}
                my="-2px"
                py="2px"
                textDecoration="none"
              >
                {text}
              </Text>
            ) : (
              text
            ),
          )}
        </Text>
      )}
      {poweredBy && (
        <Flex alignItems="center" gap="8px">
          <Text
            color="$sub"
            typography="devup24Caption12Medium"
            whiteSpace="pre"
          >
            Powered by
          </Text>
          <Image
            alt="Devup24"
            flexShrink="0"
            h="12.55px"
            src={withBase('/brand/devup24-wordmark.svg')}
            w="76.91px"
          />
          <Text
            color="$sub"
            typography="devup24Caption12Medium"
            whiteSpace="pre"
          >
            {OPEN_SOURCE}
          </Text>
        </Flex>
      )}
    </VStack>
  )
}
