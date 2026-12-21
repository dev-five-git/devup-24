import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'
import { redirect } from 'next/navigation'

import { Icon } from '@/components/common/Icon'
import { serverApi } from '@/lib/api'

import { version } from '../../../package.json'
import { SetupForm } from './SetupForm'
import { remainingMinutes, SetupLocked } from './SetupLocked'
import { timezoneOptions } from './timezones'

export const dynamic = 'force-dynamic'

/** SCR-01 처음 설정 (Figma 11:787); SCR-01-3 while the code form is locked (11:959). */
export default async function SetupPage() {
  const api = await serverApi()
  const { data } = await api.get('/api/setup')
  if (data && !data.needsSetup) redirect('/login')

  return (
    <VStack alignItems="center" bg="$canvas" minH="100dvh">
      <Box flex="1" w="1px" />
      <VStack
        as="main"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="16px"
        gap="24px"
        p="40px"
        w="440px"
      >
        <Image
          alignSelf="flex-start"
          alt="Devup24"
          h="32px"
          src="/brand/devup24-logo.svg"
          w="152.8px"
        />
        {data?.lockedUntil ? (
          <SetupLocked
            command={data.setupCodeCommand}
            minutes={remainingMinutes(data.lockedUntil)}
          />
        ) : (
          <>
            <VStack gap="8px">
              <Text
                as="h1"
                color="$title"
                m="0"
                overflowWrap="break-word"
                textWrap="pretty"
                typography="devup24Heading24Bold"
                wordBreak="keep-all"
              >
                처음 설정
              </Text>
              <Text
                color="$sub"
                overflowWrap="break-word"
                textWrap="pretty"
                typography="devup24Body14Regular"
                wordBreak="keep-all"
              >
                관리자 계정과 기본 설정을 정하면 바로 쓸 수 있습니다.
              </Text>
            </VStack>
            <SetupForm timezones={timezoneOptions()} />
          </>
        )}
      </VStack>
      <Box flex="1" w="1px" />
      <Flex alignItems="center" as="footer" h="64px" px="32px" w="100%">
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          v{version} · 오픈소스
        </Text>
        <Box flex="1" h="1px" />
        <Flex
          alignItems="center"
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="8px"
          color="$textDefault"
          gap="6px"
          h="36px"
          px="12px"
        >
          <Icon bg="$sub" name="translate" size="16px" />
          <Text typography="devup24Body14Medium" whiteSpace="pre">
            한국어
          </Text>
          <Icon bg="$sub" name="caret-down" size="16px" />
        </Flex>
      </Flex>
    </VStack>
  )
}
