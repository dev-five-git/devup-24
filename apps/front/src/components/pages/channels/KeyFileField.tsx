'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import {
  type ChangeEvent,
  type DragEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { Button } from '@/components/common/Button'
import { FieldMessage } from '@/components/common/FieldMessage'
import { Icon } from '@/components/common/Icon'
import { NOT_A_KEY, readKey } from '@/lib/naver-works'

const KEEP = '바꿀 때만 새 파일을 올립니다.'

/**
 * Private Key (07-4): 처음 31:46370 · 끌어다 놓는 중 31:46378 · 올리기 실패 31:46386 · 올린 뒤
 * 31:46016 · 저장됨 83:33756. The file is read here and goes with the form; a saved one is never
 * shown, only changed.
 */
export function KeyFileField({
  saved,
  error,
}: {
  saved: boolean
  error?: string
}) {
  const [name, setName] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const [refused, setRefused] = useState(false)
  const chooser = useRef<HTMLInputElement>(null)
  const value = useRef<HTMLInputElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const id = useId()
  const wrong = refused ? NOT_A_KEY : error
  const held = name !== null || saved
  const message = wrong ?? (saved && !name ? KEEP : undefined)

  // The button that opened the chooser is gone with the first file.
  useEffect(() => {
    if (name) row.current?.querySelector('button')?.focus()
  }, [name])

  async function take(file: File) {
    const key = await readKey(file)
    setRefused(!key)
    if (!key || !value.current) return
    setName(file.name)
    value.current.value = key
    // As if it were typed: the form takes its error away, and asks before closing.
    value.current.dispatchEvent(new Event('input', { bubbles: true }))
  }
  function picked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void take(file)
  }
  function dragged(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setOver(true)
  }
  function left(event: DragEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setOver(false)
  }
  function dropped(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) void take(file)
  }
  const choose = () => chooser.current?.click()

  return (
    <VStack
      aria-labelledby={`${id}-label`}
      as="fieldset"
      border="none"
      gap="8px"
      m="0"
      minW="0"
      onDragLeave={left}
      onDragOver={dragged}
      onDrop={dropped}
      p="0"
    >
      <Text
        color="$title"
        id={`${id}-label`}
        typography="devup24Body14SemiBold"
      >
        Private Key
      </Text>
      {held && !over ? (
        <Flex
          ref={row}
          alignItems="center"
          bg="$surface"
          border={
            wrong ? 'solid 1px $statusDownFg' : 'solid 1px $borderDefault'
          }
          borderRadius="8px"
          gap="8px"
          px="12px"
          py="10px"
        >
          <Icon bg="$sub" name="key" size="20px" />
          <Flex flex="1" minW="0">
            <Text
              color="$title"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Body14Medium"
              whiteSpace="nowrap"
            >
              {name ?? '저장됨'}
            </Text>
            {name && (
              <Text
                color="$title"
                display={['none', null, 'block']}
                flexShrink="0"
                typography="devup24Body14Medium"
                whiteSpace="pre"
              >
                {' · 올림'}
              </Text>
            )}
          </Flex>
          {/* 44 to press under 1024, in the 54 of the row (검수 12/23 02:40). */}
          <Box my={['-6px', null, null, '0']}>
            <Button
              aria-describedby={message && `${id}-message`}
              aria-label="Private Key 바꾸기"
              data-error={wrong ? '' : undefined}
              onClick={choose}
              size="sm"
              touch
              variant="ghost"
            >
              바꾸기
            </Button>
          </Box>
        </Flex>
      ) : (
        <VStack
          _active={{ bg: '$pressed' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ bg: '$muted' }}
          alignItems="center"
          appearance="none"
          aria-describedby={message && `${id}-message`}
          as="button"
          bg={over ? '$primarySubtle' : '$subtle'}
          border={
            over
              ? 'dashed 1px $primary'
              : wrong
                ? 'dashed 1px $statusDownFg'
                : 'dashed 1px $strong'
          }
          borderRadius="8px"
          cursor="pointer"
          data-error={wrong ? '' : undefined}
          gap="6px"
          onClick={choose}
          px="16px"
          py="20px"
          type="button"
          w="100%"
        >
          <Icon
            bg={over ? '$primary' : '$sub'}
            name="upload-simple"
            size="20px"
          />
          {over ? (
            <Text color="$primary" typography="devup24Body14Medium">
              여기에 놓으세요
            </Text>
          ) : (
            <>
              <Text
                color="$title"
                display={['none', null, 'block']}
                typography="devup24Body14Medium"
              >
                .key 파일을 끌어다 놓거나 눌러서 고르기
              </Text>
              <Text
                color="$title"
                display={['block', null, 'none']}
                typography="devup24Body14Medium"
              >
                눌러서 .key 파일 고르기
              </Text>
            </>
          )}
        </VStack>
      )}
      {message && (
        <FieldMessage error={Boolean(wrong)} id={`${id}-message`}>
          {message}
        </FieldMessage>
      )}
      {/* No accept: a phone may not know .key, and what is in the file says it. */}
      <input
        ref={chooser}
        aria-label="Private Key 파일 고르기"
        hidden
        onChange={picked}
        type="file"
      />
      <input ref={value} name="privateKey" type="hidden" />
    </VStack>
  )
}
