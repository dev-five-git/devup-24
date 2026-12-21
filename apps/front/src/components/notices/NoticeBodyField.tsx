import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useId } from 'react'

import { Icon } from '@/components/common/Icon'
import { charCount } from '@/lib/incident-text'
import { NOTICE_MAX } from '@/lib/notices'

/**
 * 내용 of a notice or a 기록 (08-4 11:20143): 120 high with "78 / 2,000자" under it. Past
 * 2,000 the count turns red and the form does not post (as 06 메모).
 */
export function NoticeBodyField({
  value,
  onChange,
  error,
  id,
}: {
  value: string
  onChange: (value: string) => void
  error?: string
  id?: string
}) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const used = [...value].length
  const over = used > NOTICE_MAX
  return (
    <VStack gap="8px">
      <Text
        as="label"
        color="$title"
        htmlFor={fieldId}
        typography="devup24Body14SemiBold"
      >
        내용
      </Text>
      <Box
        _focus={{
          border: error ? 'solid 2px $statusDownFg' : 'solid 2px $ring',
          px: '11px',
          py: '9px',
        }}
        aria-describedby={`${fieldId}-count`}
        aria-invalid={error || over ? true : undefined}
        as="textarea"
        bg="$surface"
        border={error ? 'solid 2px $statusDownFg' : 'solid 1px $strong'}
        borderRadius="8px"
        color="$title"
        h="120px"
        id={fieldId}
        onChange={(e: { target: HTMLTextAreaElement }) =>
          onChange(e.target.value)
        }
        outline="none"
        px={error ? '11px' : '12px'}
        py={error ? '9px' : '10px'}
        resize="vertical"
        typography="devup24Body14Regular"
        value={value}
      />
      <Flex alignItems="center" gap="4px">
        {error && (
          <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
        )}
        <Text
          color="$statusDownFg"
          flex="1"
          typography="devup24Caption12Medium"
        >
          {error}
        </Text>
        <Text
          color={over ? '$statusDownFg' : '$sub'}
          id={`${fieldId}-count`}
          typography="devup24Caption12Regular"
        >
          {charCount(used, NOTICE_MAX)}
        </Text>
      </Flex>
    </VStack>
  )
}
