'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import {
  type DragEvent,
  type KeyboardEvent,
  type Ref,
  useEffect,
  useRef,
  useState,
} from 'react'

import { Button } from '@/components/common/Button'
import { Icon, type IconName } from '@/components/common/Icon'
import { groupLabel } from '@/lib/status-page-editor'

/** 44 to press on a phone, 32 from 600 (12/22). */
function IconAction({
  icon,
  label,
  onClick,
}: {
  icon: IconName
  label: string
  onClick: () => void
}) {
  return (
    <Box
      _active={{ bg: '$pressed' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      _hover={{ bg: '$muted' }}
      alignItems="center"
      appearance="none"
      aria-label={label}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="6px"
      boxSize={['44px', '32px']}
      cursor="pointer"
      display="flex"
      flexShrink="0"
      justifyContent="center"
      onClick={onClick}
      p="0"
      type="button"
    >
      <Icon bg="$sub" name={icon} size="20px" />
    </Box>
  )
}

/**
 * A 묶음's head (08-2 11:17869): handle, name, [이름 바꾸기] and 지우기. Renaming edits in
 * place; Enter or leaving the field keeps it, Esc goes back. Under 600, and from 1024 to 1279
 * beside the 미리보기 (79:8292), [이름 바꾸기] is its pencil alone, so the name is not cut.
 */
export function EditorGroupHeader({
  name,
  lifted,
  renaming,
  handleRef,
  onHandleKey,
  onDragStart,
  onDragEnd,
  onRename,
  onRenaming,
  onRemove,
}: {
  name: string
  lifted: boolean
  renaming: boolean
  handleRef: Ref<HTMLButtonElement>
  onHandleKey: (event: KeyboardEvent<HTMLButtonElement>) => void
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
  onRename: (name: string) => void
  onRenaming: (on: boolean) => void
  onRemove: () => void
}) {
  const [draft, setDraft] = useState(name)
  const field = useRef<HTMLInputElement>(null)
  // A new or renamed 묶음 takes the typing at once.
  useEffect(() => {
    if (renaming) field.current?.focus()
  }, [renaming])
  const shown = name.trim() || '이름 없는 묶음'
  const label = groupLabel(name)

  function rename() {
    setDraft(name)
    onRenaming(true)
  }

  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      onRename(draft)
      onRenaming(false)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setDraft(name)
      onRenaming(false)
    }
  }

  return (
    <Flex
      alignItems="center"
      gap="8px"
      h={['44px', '36px']}
      // The trash can stays as far from the edge as with its 32.
      mr={['-6px', '0']}
    >
      <Box
        ref={handleRef}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        appearance="none"
        aria-label={`${label} 옮기기`}
        aria-pressed={lifted}
        as="button"
        bg="transparent"
        border="none"
        borderRadius="4px"
        cursor="grab"
        draggable
        flexShrink="0"
        onDragEnd={onDragEnd}
        onDragStart={onDragStart}
        onKeyDown={onHandleKey}
        p="0"
        type="button"
      >
        <Icon bg={lifted ? '$primary' : '$sub'} name="list" size="24px" />
      </Box>
      {renaming ? (
        <Box
          ref={field}
          _focus={{ border: 'solid 2px $ring', outline: 'none', px: '11px' }}
          aria-label="묶음 이름"
          as="input"
          bg="$surface"
          border="solid 1px $strong"
          borderRadius="8px"
          color="$title"
          flex="1"
          h="36px"
          maxLength={100}
          minW="0"
          onBlur={() => {
            onRename(draft)
            onRenaming(false)
          }}
          onChange={(e: { target: HTMLInputElement }) =>
            setDraft(e.target.value)
          }
          onKeyDown={key}
          placeholder="묶음 이름"
          px="12px"
          typography="devup24Body14Regular"
          value={draft}
        />
      ) : (
        <>
          <Text
            color={name.trim() ? '$title' : '$sub'}
            flex="1"
            overflow="hidden"
            textOverflow="ellipsis"
            typography="devup24Body14SemiBold"
            whiteSpace="nowrap"
          >
            {shown}
          </Text>
          <Flex display={['none', 'flex', null, 'none', 'flex']} flexShrink="0">
            <Button
              aria-label={`${label} 이름 바꾸기`}
              icon="pencil-simple"
              onClick={rename}
              size="sm"
              variant="ghost"
            >
              이름 바꾸기
            </Button>
          </Flex>
          <Flex
            display={['flex', 'none', null, 'flex', 'none']}
            flexShrink="0"
            mr="-8px"
          >
            <IconAction
              icon="pencil-simple"
              label={`${label} 이름 바꾸기`}
              onClick={rename}
            />
          </Flex>
        </>
      )}
      <IconAction icon="trash" label={`${label} 지우기`} onClick={onRemove} />
    </Flex>
  )
}
