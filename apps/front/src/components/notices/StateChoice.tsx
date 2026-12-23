import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { NOTICE_STEPS } from '@/lib/notices'
import { NOTICE_STATE, type NoticeState } from '@/lib/public-status'

/** 단계 (08-4 11:20143): four radio chips, the chosen one in primary with a ring dot. */
export function StateChoice({
  name,
  value,
  onChange,
}: {
  name: string
  value: NoticeState
  onChange: (state: NoticeState) => void
}) {
  return (
    <VStack as="fieldset" border="none" m="0" p="0">
      {/* A legend is not one of the fieldset's items: no gap comes under it. */}
      <Text
        as="legend"
        color="$title"
        mb="8px"
        p="0"
        typography="devup24Body14SemiBold"
      >
        단계
      </Text>
      <Flex flexWrap="wrap" gap="8px">
        {NOTICE_STEPS.map((step) => {
          const on = step === value
          return (
            <Flex
              key={step}
              _focusWithin={{
                outline: '2px solid $ring',
                outlineOffset: '2px',
              }}
              _hover={{ bg: on ? '$primarySubtle' : '$subtle' }}
              alignItems="center"
              as="label"
              bg={on ? '$primarySubtle' : '$surface'}
              border={on ? 'solid 2px $primary' : 'solid 1px $strong'}
              borderRadius="8px"
              cursor="pointer"
              gap="8px"
              h="40px"
              px={on ? '13px' : '14px'}
            >
              <Box
                appearance="none"
                as="input"
                bg="$surface"
                border={on ? 'solid 5px $primary' : 'solid 1.5px $strong'}
                borderRadius="8px"
                boxSize="16px"
                checked={on}
                cursor="pointer"
                m="0"
                name={name}
                onChange={() => onChange(step)}
                outline="none"
                type="radio"
                value={step}
              />
              <Text
                color={on ? '$primary' : '$textDefault'}
                typography={
                  on ? 'devup24Body14SemiBold' : 'devup24Body14Medium'
                }
                whiteSpace="pre"
              >
                {NOTICE_STATE[step]}
              </Text>
            </Flex>
          )
        })}
      </Flex>
    </VStack>
  )
}
