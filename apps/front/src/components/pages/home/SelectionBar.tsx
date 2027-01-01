'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import { useContext } from 'react'
import { useFormStatus } from 'react-dom'

import { Button } from '@/components/common/Button'

import { SelectionContext } from './selection'

/**
 * 선택 막대 (SCR-03-9 11:3782, 명세 42:43631): over the header row's column names from the first
 * picked row on, so the table stays where it is. It hangs from the 이름 header, which is kept 56
 * from the left (TableScroll), and reaches to the right edge in view; the header row takes its
 * colour from it. Tab goes 모두 선택, these buttons, the first row.
 */
export function SelectionBar() {
  const selection = useContext(SelectionContext)
  // Which of the two was pressed; nothing once it is answered.
  const sent = useFormStatus().data?.get('action')
  if (!selection || selection.count === 0) return null
  const { count, paused, pending, clear } = selection
  return (
    <Flex
      alignItems="center"
      bg="$primarySubtle"
      bottom="0"
      data-selection-bar=""
      gap="8px"
      left="0"
      pos="absolute"
      pr="8px"
      top="0"
      w="calc(100cqw - 56px)"
    >
      <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
        {`${count}개 선택됨`}
      </Text>
      <Box flex="1" />
      <Button
        aria-busy={sent === 'pause'}
        disabled={pending || paused === count}
        icon="pause"
        name="action"
        size="sm"
        touch
        type="submit"
        value="pause"
        variant="secondary"
      >
        {sent === 'pause' ? '정지하는 중…' : '일시 정지'}
      </Button>
      <Button
        aria-busy={sent === 'resume'}
        disabled={pending || paused === 0}
        icon="play"
        name="action"
        size="sm"
        touch
        type="submit"
        value="resume"
        variant="secondary"
      >
        {sent === 'resume' ? '켜는 중…' : '다시 켜기'}
      </Button>
      <Button onClick={clear} size="sm" touch variant="ghost">
        선택 해제
      </Button>
    </Flex>
  )
}
