import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { CopyField } from '@/components/common/CopyField'

import { RotateToken } from './RotateToken'

export interface SignalAddressProps {
  monitorId: number
  /** The push address with the host the admin screen was opened at (명세 11:11604). */
  url: string
}

/** The example a job adds as its last line; a space in msg would make curl refuse the URL. */
const EXAMPLE = '?status=up&msg=백업%20완료&ping=720'

/** "…/api/push/4f9c…2a4b": the token shortened for reading; copying takes the whole. */
export function shortToken(url: string): string {
  return url.replace(/([0-9a-f]{4})[0-9a-f]{56}([0-9a-f]{4})$/, '$1…$2')
}

/**
 * 신호 주소 (SCR-04-3 11:10435): the address to copy, [다시 만들기], and a curl line for the
 * end of the job.
 */
export function SignalAddress({ monitorId, url }: SignalAddressProps) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="20px"
      pb="24px"
      pt="20px"
      px="24px"
    >
      <VStack gap="4px">
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          신호 주소
        </Text>
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          작업이 끝날 때 이 주소를 부르게 하면, 유예 시간이 끝날 때까지 신호가
          없을 때 장애로 기록합니다.
        </Text>
      </VStack>
      <Flex alignItems="flex-start" flexWrap="wrap" gap="8px">
        <Box flex="1" minW={['100%', null, null, null, '0']}>
          <CopyField command={url} />
        </Box>
        <RotateToken id={monitorId} />
      </Flex>
      <VStack gap="8px">
        <Text color="$title" typography="devup24Body14SemiBold">
          명령 예시 (작업 마지막 줄에 넣기)
        </Text>
        <CopyField
          command={`curl -fsS "${url}${EXAMPLE}"`}
          shown={`curl -fsS "${shortToken(url)}${EXAMPLE}"`}
        />
        <Text
          color="$sub"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          실패를 알릴 때는 status=down으로 보내면 바로 장애로 기록합니다.
        </Text>
      </VStack>
    </VStack>
  )
}
