'use client'

import { Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, type DragEvent, useRef, useState } from 'react'

import { FieldMessage } from '@/components/common/FieldMessage'
import { Icon } from '@/components/common/Icon'

/**
 * Where a 설정 파일 is dropped or chosen (SCR-13-5 31:38487, 끌어다 놓는 중 84:34742, 틀린 파일
 * 84:34760).
 */
export function FileDrop({
  error,
  onFile,
}: {
  error: string | null
  onFile: (file: File) => void
}) {
  const [over, setOver] = useState(false)
  const chooser = useRef<HTMLInputElement>(null)

  function picked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onFile(file)
  }
  function dragged(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setOver(true)
  }
  function dropped(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <VStack gap="8px">
      <VStack
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ bg: '$muted' }}
        alignItems="center"
        appearance="none"
        aria-describedby={error ? 'config-file-error' : undefined}
        as="button"
        bg={over ? '$primarySubtle' : '$subtle'}
        border={
          over
            ? 'dashed 1px $primary'
            : error
              ? 'dashed 1px $statusDownFg'
              : 'dashed 1px $strong'
        }
        borderRadius="8px"
        cursor="pointer"
        gap="8px"
        id="config-file"
        onClick={() => chooser.current?.click()}
        onDragLeave={() => setOver(false)}
        onDragOver={dragged}
        onDrop={dropped}
        px="16px"
        py={['24px', null, '28px']}
        type="button"
        w="100%"
      >
        <Icon
          bg={over ? '$primary' : '$sub'}
          name="upload-simple"
          size="24px"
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
              설정 파일을 끌어다 놓거나 눌러서 고르기
            </Text>
            <Text
              color="$title"
              display={['block', null, 'none']}
              typography="devup24Body14Medium"
            >
              눌러서 설정 파일 고르기
            </Text>
          </>
        )}
        <Text color="$sub" typography="devup24Caption12Regular">
          .yaml · .yml · .json, 최대 5MB
        </Text>
      </VStack>
      {error && (
        <FieldMessage error id="config-file-error">
          {error}
        </FieldMessage>
      )}
      {/* No accept: a phone may not know .yaml, and the name says it. */}
      <input
        ref={chooser}
        aria-label="설정 파일 고르기"
        hidden
        onChange={picked}
        type="file"
      />
    </VStack>
  )
}
