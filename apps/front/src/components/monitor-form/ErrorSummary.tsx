'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/**
 * To the first box to fix. In 요청 머리글 the caret waits after the first name without a value, so
 * the value can be pasted at once.
 */
export function focusFirstError() {
  const box = document.querySelector<HTMLElement>('form [aria-invalid="true"]')
  box?.focus()
  if (!(box instanceof HTMLTextAreaElement)) return
  const blank = /:[ \t]*$/m.exec(box.value)
  if (!blank) return
  const at = blank.index + blank[0].length
  box.setSelectionRange(at, at)
}

/**
 * 입력이 틀렸을 때 (SCR-05-6 11:12133): how many fields to fix, that nothing typed was lost,
 * and [첫 번째 칸으로 이동], which moves focus there.
 */
export function ErrorSummary({ count }: { count: number }) {
  return (
    <Flex
      bg="$statusDownBg"
      border="solid 1px $statusDownFg"
      borderRadius="8px"
      gap="10px"
      px="16px"
      py="12px"
      role="alert"
    >
      <Icon bg="$statusDownFg" name="warning-circle-fill" size="20px" />
      <VStack alignItems="flex-start" flex="1" gap="4px">
        <Text color="$statusDownFg" typography="devup24Body14SemiBold">
          {`고칠 곳이 ${count}개 있습니다`}
        </Text>
        <Text color="$textDefault" typography="devup24Body14Regular">
          입력한 값은 그대로 두었습니다. 표시된 칸을 고친 뒤 다시 저장해 주세요.
        </Text>
        <Flex
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ textDecoration: 'underline' }}
          alignItems="center"
          appearance="none"
          as="button"
          bg="transparent"
          border="none"
          color="$link"
          cursor="pointer"
          gap="4px"
          mt="4px"
          onClick={focusFirstError}
          p="0"
          type="button"
        >
          <Text typography="devup24Body14SemiBold">첫 번째 칸으로 이동</Text>
          <Icon bg="$link" name="caret-right" size="16px" />
        </Flex>
      </VStack>
    </Flex>
  )
}
