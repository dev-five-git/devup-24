'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, useActionState, useState } from 'react'

import { type NoteState, saveNote } from '@/actions/incident'
import { Button } from '@/components/common/Button'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { charCount } from '@/lib/incident-text'

const MAX = 1000

/**
 * 메모 (SCR-06-2 11:14187): the cause and what was done, for the team only — not shown on the
 * status page. 1,000자 with a live count that turns red past it, when 저장 is off (명세
 * 11:14793); 저장 keeps it.
 */
export function IncidentNote({ id, note }: { id: number; note: string }) {
  const [state, action, pending] = useActionState<NoteState, FormData>(
    saveNote,
    {
      error: null,
      saved: 0,
    },
  )
  const field = `incident-${id}-note`
  const [used, setUsed] = useState([...note].length)
  const over = used > MAX
  function count(event: ChangeEvent<HTMLTextAreaElement>) {
    setUsed([...event.currentTarget.value].length)
  }
  // The toast region sits outside the form: resetting the form after the action would empty it.
  return (
    <>
      <VStack
        action={action}
        as="form"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        gap="12px"
        p="24px"
      >
        <VStack gap="4px">
          <Text
            as="label"
            color="$title"
            htmlFor={field}
            typography="devup24Heading16SemiBold"
          >
            메모
          </Text>
          <Text
            color="$sub"
            id={`${field}-help`}
            typography="devup24Body14Regular"
          >
            원인과 조치를 적어 둡니다. 상태 페이지에는 보이지 않습니다.
          </Text>
        </VStack>
        <input name="id" type="hidden" value={id} />
        <Box
          _focus={{ border: 'solid 2px $ring', px: '11px', py: '9px' }}
          aria-describedby={`${field}-help ${field}-count`}
          as="textarea"
          bg="$surface"
          border="solid 1px $strong"
          borderRadius="8px"
          color="$title"
          defaultValue={note}
          h="96px"
          id={field}
          name="note"
          onChange={count}
          outline="none"
          px="12px"
          py="10px"
          resize="vertical"
          typography="devup24Body14Regular"
        />
        <Flex alignItems="center">
          <Text
            color={over ? '$statusDownFg' : '$sub'}
            id={`${field}-count`}
            typography="devup24Caption12Regular"
          >
            {charCount(used, MAX)}
          </Text>
          {state.error && (
            <Text
              color="$statusDownFg"
              ml="12px"
              role="alert"
              typography="devup24Caption12Regular"
            >
              {state.error}
            </Text>
          )}
          <Box flex="1" />
          <Button
            aria-busy={pending}
            disabled={pending || over}
            touch
            type="submit"
            variant="secondary"
          >
            {pending ? '저장하는 중…' : '저장'}
          </Button>
        </Flex>
      </VStack>
      <ToastRegion>
        {state.saved > 0 && (
          <Toast key={state.saved} text="메모를 저장했습니다" tone="success" />
        )}
      </ToastRegion>
    </>
  )
}
