import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { TextLink } from '@/components/common/TextLink'
import type { MonitorKind } from '@/components/dashboard/labels'
import { withBase } from '@/lib/base-path'

import { KINDS } from './kinds'

/**
 * Top of 감시 대상 추가·수정 (SCR-05 11:11614, 05-2 4:4311): back link, title and, once a kind
 * is picked, "종류: 웹 [바꾸기]" with the note on required fields. Editing cannot change the
 * kind (명세 11:23384).
 */
export function FormHeader({
  title,
  back,
  kind,
  changeable = false,
}: {
  title: string
  back: { href: string; label: string }
  kind?: MonitorKind
  changeable?: boolean
}) {
  const item = KINDS.find((k) => k.kind === kind)
  return (
    <VStack gap="8px">
      <Flex alignItems="center" h="32px">
        <TextLink
          href={back.href}
          icon="caret-left"
          iconPosition="start"
          size="md"
        >
          {back.label}
        </TextLink>
      </Flex>
      <Text as="h2" color="$title" m="0" typography="devup24Heading24Bold">
        {title}
      </Text>
      {item && (
        <>
          <Flex alignItems="center" gap="6px">
            <Box
              bg="$sub"
              boxSize="16px"
              maskImage={`url(${withBase('/icons/')}${item.icon}.svg)`}
              maskPos="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
            <Text color="$textDefault" typography="devup24Body14Regular">
              {`종류: ${item.title}`}
            </Text>
            {changeable && (
              <TextLink href={`/monitors/new?change=${item.kind}`} size="md">
                바꾸기
              </TextLink>
            )}
          </Flex>
          <Text color="$sub" mt="8px" typography="devup24Caption12Regular">
            선택 표시가 없는 항목은 필수입니다.
          </Text>
        </>
      )}
    </VStack>
  )
}
