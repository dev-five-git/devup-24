import { Box, Center, Flex, Image, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/**
 * Top of the public page (SCR-09 4:2825, 09-M 4:3571): the customer's logo and 서비스 상태,
 * or the page title without a logo, and the 화면 언어 (1차 한국어 only). `named`: the title beside
 * the logo too, where nothing else on the screen says it (09-5 31:47863). `language`: not on a 정적
 * 상태 페이지, which is in one (09-X5 124:38843).
 */
export function PublicHeader({
  logoUrl,
  logoAlt,
  title,
  named = false,
  language = true,
}: {
  logoUrl: string | null
  logoAlt: string | null
  title: string
  named?: boolean
  language?: boolean
}) {
  return (
    <Center
      as="header"
      bg="$surface"
      borderBottom="solid 1px $borderDefault"
      px="16px"
      py={['14px', null, '20px']}
      w="100%"
    >
      <Flex alignItems="center" gap="12px" maxW="880px" w="100%">
        {logoUrl && (
          <>
            <Image
              alt={logoAlt ?? ''}
              flexShrink="0"
              h={['18px', null, '22px']}
              objectFit="contain"
              src={logoUrl}
              w="auto"
            />
            <Box bg="$borderDefault" flexShrink="0" h="20px" w="1px" />
          </>
        )}
        <Text
          color="$textDefault"
          flex="1"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body16Medium"
          wordBreak="keep-all"
        >
          {logoUrl && !named ? '서비스 상태' : title}
        </Text>
        {language && (
          <Flex
            alignItems="center"
            border="solid 1px $borderDefault"
            borderRadius="8px"
            color="$textDefault"
            flexShrink="0"
            gap="4px"
            h="36px"
            px={['8px', null, '12px']}
          >
            <Icon bg="$sub" name="translate" size="16px" />
            <Text
              display={['none', null, 'inline']}
              typography="devup24Body14Medium"
              whiteSpace="pre"
            >
              한국어
            </Text>
            <Text
              aria-label="한국어"
              display={['inline', null, 'none']}
              typography="devup24Body14Medium"
              whiteSpace="pre"
            >
              한
            </Text>
            <Icon bg="$sub" name="caret-down" size="16px" />
          </Flex>
        )}
      </Flex>
    </Center>
  )
}
