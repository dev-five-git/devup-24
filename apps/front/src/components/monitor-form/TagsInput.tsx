'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { type KeyboardEvent, useId, useState } from 'react'

import { Icon } from '@/components/common/Icon'

/**
 * 태그 (선택) (SCR-05-2 4:4311): chips with ✕ and a field that suggests the tags already in
 * use; Enter or a comma adds one, Backspace in the empty field takes the last off. Each tag
 * is sent as its own "tags" value.
 */
export function TagsInput({
  defaultValue,
  suggestions,
}: {
  defaultValue: string[]
  suggestions: string[]
}) {
  const id = useId()
  const [tags, setTags] = useState(defaultValue)
  const [draft, setDraft] = useState('')

  function add(value: string) {
    const tag = value.trim()
    if (tag && !tags.includes(tag)) setTags([...tags, tag])
    setDraft('')
  }
  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add(draft)
    } else if (event.key === 'Backspace' && !draft && tags.length) {
      setTags(tags.slice(0, -1))
    }
  }
  function type(event: { currentTarget: HTMLInputElement }) {
    setDraft(event.currentTarget.value)
  }
  function leave() {
    add(draft)
  }

  return (
    <VStack gap="8px" minW="0" w="100%">
      <Text
        as="label"
        color="$title"
        htmlFor={id}
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
      >
        태그 (선택)
      </Text>
      <Flex
        _focusWithin={{ border: 'solid 2px $ring', px: '7px' }}
        alignItems="center"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        flexWrap="wrap"
        gap="6px"
        minH="40px"
        px="8px"
        py="4px"
      >
        {tags.map((tag) => (
          <Flex
            key={tag}
            alignItems="center"
            bg="$muted"
            borderRadius="4px"
            gap="2px"
            h="24px"
            pl="8px"
            pr="2px"
          >
            <input name="tags" type="hidden" value={tag} />
            <Text color="$title" typography="devup24Caption12Medium">
              {tag}
            </Text>
            <Center
              _hover={{ bg: '$pressed' }}
              appearance="none"
              aria-label={`${tag} 태그 빼기`}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="4px"
              boxSize="20px"
              cursor="pointer"
              onClick={() => setTags(tags.filter((t) => t !== tag))}
              p="0"
              type="button"
            >
              <Icon bg="$sub" name="x" size="12px" />
            </Center>
          </Flex>
        ))}
        <Box
          appearance="none"
          as="input"
          bg="transparent"
          border="none"
          color="$title"
          flex="1"
          h="30px"
          id={id}
          list={`${id}-list`}
          minW="80px"
          onBlur={leave}
          onChange={type}
          onKeyDown={key}
          outline="none"
          // The suggestions open as you type; one caret (the field's) is enough.
          selectors={{
            '&::-webkit-calendar-picker-indicator': { display: 'none' },
          }}
          typography="devup24Body14Regular"
          value={draft}
        />
        <Icon bg="$sub" name="caret-down" size="16px" />
      </Flex>
      <datalist id={`${id}-list`}>
        {suggestions
          .filter((s) => !tags.includes(s))
          .map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
      </datalist>
    </VStack>
  )
}
