'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { useRef } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { closeDialog, escapeDialog } from '@/components/common/leave'
import { outsideDialog, pressBegins } from '@/components/common/outside'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'

export interface FailedRow {
  id: number
  name: string
  /** "13:58" in the install's time zone. */
  failedAt: string
  reason: string
}

const COLUMNS = ['이름', '실패 시각', '이유']

/**
 * [자세히] of 감시 서버 인터넷 이상 (SCR-03-8): the failed targets in the SCR-02-6 window
 * (Figma 11:1226) — 이름 · 실패 시각 · 이유 (명세 11:11591).
 */
export function ProbeDetails({ rows }: { rows: FailedRow[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  function open() {
    dialog.current?.showModal()
  }
  function close() {
    closeDialog(dialog.current)
  }
  return (
    <>
      <Button onClick={open} size="sm" touch variant="secondary">
        자세히
      </Button>
      <Box
        ref={dialog}
        aria-labelledby="probe-details-title"
        as="dialog"
        bg="$surface"
        border="none"
        borderRadius="16px"
        boxShadow="0 16px 48px 0 #12121A33"
        maxW="calc(100% - 32px)"
        onCancel={escapeDialog}
        onClick={outsideDialog}
        onPointerDown={pressBegins}
        p="24px"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        w="560px"
      >
        <VStack gap="24px">
          <Flex alignItems="center" gap="8px">
            <Text
              as="h2"
              color="$title"
              flex="1"
              id="probe-details-title"
              m="0"
              typography="devup24Heading20SemiBold"
              wordBreak="keep-all"
            >
              {`함께 실패한 대상 ${rows.length}개`}
            </Text>
            <Center
              _active={{ bg: '$pressed' }}
              _focusVisible={{
                outline: '2px solid $ring',
                outlineOffset: '2px',
              }}
              _hover={{ bg: '$muted' }}
              appearance="none"
              aria-label="닫기"
              as="button"
              bg="transparent"
              border="none"
              borderRadius="8px"
              boxSize={['44px', null, null, '36px']}
              cursor="pointer"
              flexShrink="0"
              onClick={close}
              p="0"
              type="button"
            >
              <Icon bg="$sub" name="x" size="20px" />
            </Center>
          </Flex>
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            감시 서버의 인터넷이 돌아오면 경고는 저절로 사라집니다.
          </Text>
          <Box
            border="solid 1px $borderDefault"
            borderRadius="12px"
            maxH="50dvh"
            overflowY="auto"
          >
            <Box as="table" borderCollapse="collapse" w="100%">
              <VisuallyHidden as="caption">함께 실패한 대상</VisuallyHidden>
              <Box as="thead" bg="$subtle">
                <Box as="tr" borderBottom="solid 1px $borderDefault" h="40px">
                  {COLUMNS.map((label) => (
                    <Box
                      key={label}
                      as="th"
                      p="0"
                      px="16px"
                      scope="col"
                      textAlign="left"
                    >
                      <Text
                        color="$sub"
                        typography="devup24Caption12SemiBold"
                        whiteSpace="pre"
                      >
                        {label}
                      </Text>
                    </Box>
                  ))}
                </Box>
              </Box>
              <Box as="tbody">
                {rows.map((row) => (
                  <Box
                    key={row.id}
                    as="tr"
                    borderBottom="solid 1px $borderDefault"
                    h="44px"
                    selectors={{ '&:last-child': { borderBottom: 'none' } }}
                  >
                    <Box as="td" px="16px">
                      <Text
                        color="$title"
                        typography="devup24Body14Medium"
                        wordBreak="keep-all"
                      >
                        {row.name}
                      </Text>
                    </Box>
                    <Box as="td" px="16px">
                      <Text
                        color="$textDefault"
                        typography="devup24Body14Regular"
                        whiteSpace="pre"
                      >
                        {row.failedAt}
                      </Text>
                    </Box>
                    <Box as="td" px="16px">
                      <Text
                        color="$textDefault"
                        fontVariantLigatures="none"
                        overflowWrap="anywhere"
                        typography="devup24Body14Regular"
                        wordBreak="keep-all"
                      >
                        {row.reason}
                      </Text>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
          <Flex alignItems="center" justifyContent="flex-end">
            <Button onClick={close} variant="secondary">
              닫기
            </Button>
          </Flex>
        </VStack>
      </Box>
    </>
  )
}
