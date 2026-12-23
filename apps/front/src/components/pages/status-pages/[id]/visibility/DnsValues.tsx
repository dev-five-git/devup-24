'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { useCopy } from '@/components/common/useCopy'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import type { WantedRecord } from '@/lib/domain-text'

/**
 * What the customer puts into the DNS (08-6 31:46585): 종류 · 이름 · 값 beside each other, under each
 * other below 768 (08-6-M 72:62780). A long name goes on in the next line and is never cut.
 */
export function DnsValues({
  domain,
  wanted,
}: {
  domain: string
  wanted: WantedRecord
}) {
  const { copy, shortcut, source, state } = useCopy<HTMLElement>(wanted.value)
  const copied = state === 'copied'
  const values = [
    { label: '종류', value: wanted.kind },
    { label: '이름', value: domain },
    { label: '값', ref: source, value: wanted.value },
  ]
  return (
    <>
      <Flex
        alignItems={['stretch', null, 'center']}
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="8px"
        flexDirection={['column', null, 'row']}
        gap={['12px', null, '16px']}
        px="12px"
        py={['12px', null, '10px']}
      >
        <Flex
          as="dl"
          flex="1"
          flexDirection={['column', null, 'row']}
          gap={['12px', null, '16px']}
          m="0"
          minW="0"
        >
          {values.map(({ label, ref, value }) => (
            <VStack key={label} gap="2px" minW="0">
              <Text as="dt" color="$sub" typography="devup24Caption12Regular">
                {label}
              </Text>
              <Text
                ref={ref}
                as="dd"
                color="$title"
                fontVariantLigatures="none"
                m="0"
                overflowWrap="anywhere"
                typography="devup24Body14Medium"
              >
                {value}
              </Text>
            </VStack>
          ))}
        </Flex>
        <Button
          icon={copied ? 'check' : 'copy'}
          iconColor={copied ? '$statusUpFg' : undefined}
          onClick={copy}
          size="sm"
          stacked
          variant="secondary"
        >
          {copied ? (
            <Box as="span" color="$statusUpFg">
              복사됨
            </Box>
          ) : (
            '값 복사'
          )}
        </Button>
      </Flex>
      <VisuallyHidden aria-live="polite">
        {copied ? '복사했습니다' : ''}
      </VisuallyHidden>
      {state === 'failed' && (
        <Flex alignItems="flex-start" gap="4px" role="alert">
          <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
          <Text
            color="$statusDownFg"
            flex="1"
            typography="devup24Caption12Medium"
            wordBreak="keep-all"
          >
            {`복사하지 못했습니다. 선택된 값을 ${shortcut}로 복사해 주세요.`}
          </Text>
        </Flex>
      )}
    </>
  )
}
