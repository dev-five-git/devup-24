'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { DragEvent, KeyboardEvent, Ref } from 'react'

import { Icon } from '@/components/common/Icon'
import type { EditorItem } from '@/lib/status-page-editor'

/**
 * One service in 보여 줄 서비스 (08-2 11:17869): handle (≡), the monitor's name, its 표시 이름
 * and ✕. A lifted row (Space on the handle, or dragged) has the purple border of 11:19056.
 */
export function EditorServiceRow({
  item,
  lifted,
  handleRef,
  onHandleKey,
  onDragStart,
  onDragEnd,
  onDragOver,
  onName,
  onRemove,
}: {
  item: EditorItem
  lifted: boolean
  handleRef: Ref<HTMLButtonElement>
  onHandleKey: (event: KeyboardEvent<HTMLButtonElement>) => void
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onName: (name: string) => void
  onRemove: () => void
}) {
  return (
    <Flex
      alignItems="center"
      bg="$surface"
      border={lifted ? 'solid 2px $primary' : 'solid 1px $borderDefault'}
      borderRadius="8px"
      boxShadow={lifted ? '0 12px 32px 0 #12121A2E' : 'none'}
      // 표시 이름 has the second line to itself under 600 (검수 17:13), and from 1024 to 1279, where
      // the 미리보기 stands beside the form and one line has no room for it (59:57383).
      flexWrap={['wrap', 'nowrap', null, 'wrap', 'nowrap']}
      gap="8px"
      onDragOver={onDragOver}
      px={lifted ? '7px' : '8px'}
      py={lifted ? '5px' : '6px'}
    >
      <Box
        ref={handleRef}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        appearance="none"
        aria-label={`${item.monitorName} 옮기기`}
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
      {/* Narrow screens: the name gives way so 표시 이름 and 빼기 stay in the row (대표 02:01). */}
      <VStack
        flex={['1 1 0', '0 1 96px', '0 0 200px', '1 1 0', '0 0 200px']}
        minW="0"
      >
        <Text
          color="$title"
          overflow="hidden"
          textOverflow="ellipsis"
          title={item.monitorName}
          typography="devup24Body14Medium"
          whiteSpace="nowrap"
        >
          {item.monitorName}
        </Text>
      </VStack>
      <Box
        _focus={{ border: 'solid 2px $ring', outline: 'none', px: '11px' }}
        aria-label={`${item.monitorName} 표시 이름`}
        as="input"
        bg="$surface"
        border="solid 1px $strong"
        borderRadius="8px"
        color="$title"
        flex={['1 0 100%', '1', null, '1 0 100%', '1']}
        h={['44px', '36px']}
        maxLength={100}
        minW="0"
        onChange={(e: { target: HTMLInputElement }) => onName(e.target.value)}
        order={['1', '0', null, '1', '0']}
        placeholder={item.monitorName}
        px="12px"
        typography="devup24Body14Regular"
        value={item.displayName}
      />
      <Box
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ bg: '$muted' }}
        alignItems="center"
        appearance="none"
        aria-label={`${item.monitorName} 빼기`}
        as="button"
        bg="transparent"
        border="none"
        borderRadius="6px"
        boxSize="32px"
        cursor="pointer"
        display="flex"
        flexShrink="0"
        justifyContent="center"
        onClick={onRemove}
        p="0"
        type="button"
      >
        <Icon bg="$sub" name="x" size="20px" />
      </Box>
    </Flex>
  )
}
