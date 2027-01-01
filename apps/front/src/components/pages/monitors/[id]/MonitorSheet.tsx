'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { type MouseEvent, type SyntheticEvent, useRef } from 'react'

import { Icon, type IconName } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { pressBegins, pressedOutside } from '@/components/common/outside'

import { openDeleteMonitor } from './DeleteMonitor'
import { PauseToast } from './PauseToast'
import { pauseLabel, usePause } from './usePause'

export interface MonitorSheetProps {
  id: number
  name: string
  paused: boolean
}

/** One row of the sheet: 52px, icon and label (04-M2 11:11470). */
const ROW = {
  _active: { bg: '$pressed' },
  _disabled: { bg: 'transparent', cursor: 'not-allowed' },
  _focusVisible: { outline: '2px solid $ring', outlineOffset: '-2px' },
  _hover: { bg: '$subtle' },
  alignItems: 'center',
  appearance: 'none',
  bg: 'transparent',
  border: 'none',
  cursor: 'pointer',
  gap: '12px',
  h: '52px',
  px: '20px',
  textDecoration: 'none',
  w: '100%',
} as const

/** Icon and label of a row (a helper, not a component). */
function rowBody(icon: IconName, label: string, danger = false, dim = false) {
  return (
    <>
      <Icon
        bg={dim ? '$disabled' : danger ? '$danger' : '$textDefault'}
        name={icon}
        size="20px"
      />
      <Text
        color={dim ? '$disabled' : danger ? '$danger' : '$title'}
        typography="devup24Body16Medium"
        whiteSpace="pre"
      >
        {label}
      </Text>
    </>
  )
}

/**
 * ⋯ of 감시 상세 on Mobile 360 (04-M2 11:11470): the actions in a sheet from the bottom —
 * 일시 정지 or 다시 켜기, 수정 (the PC screen), 복제 and 삭제 (04-6).
 */
export function MonitorSheet({ id, name, paused }: MonitorSheetProps) {
  const sheet = useRef<HTMLDialogElement>(null)
  const pause = usePause(shut)

  function open() {
    sheet.current?.showModal()
  }
  function shut() {
    sheet.current?.close()
  }
  // Not while [일시 정지] is sent: the row says so until the answer.
  function close() {
    if (!pause.pending) shut()
  }
  function cancel(event: SyntheticEvent<HTMLDialogElement>) {
    if (pause.pending) event.preventDefault()
  }
  // A press on the dimmed area outside the panel lands on the dialog itself.
  function outside(event: MouseEvent<HTMLDialogElement>) {
    if (pressedOutside(event)) close()
  }
  function remove() {
    close()
    openDeleteMonitor()
  }

  return (
    <>
      <Center
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$muted' }}
        appearance="none"
        aria-haspopup="dialog"
        aria-label="더 보기"
        as="button"
        bg="transparent"
        border="none"
        borderRadius="8px"
        boxSize="44px"
        cursor="pointer"
        onClick={open}
        p="0"
        type="button"
      >
        <Icon bg="$title" name="dots-three" size="24px" />
      </Center>
      <Box
        ref={sheet}
        aria-label={`${name} 메뉴`}
        as="dialog"
        bg="transparent"
        border="none"
        data-motion="sheet"
        h="100%"
        m="0"
        maxH="100%"
        maxW="100%"
        onCancel={cancel}
        onClick={outside}
        onPointerDown={pressBegins}
        p="0"
        selectors={{
          '&::backdrop': {
            bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
          },
        }}
        w="100%"
      >
        <VStack
          bg="$surface"
          borderRadius="16px 16px 0 0"
          bottom="0"
          boxShadow="0 -8px 32px 0 #12121A29"
          left="0"
          pb="24px"
          pos="absolute"
          pt="8px"
          right="0"
        >
          <Center aria-hidden h="20px">
            <Box bg="$strong" borderRadius="2px" h="4px" w="36px" />
          </Center>
          <Flex px="20px" py="8px">
            <Text color="$sub" typography="devup24Body14SemiBold">
              {name}
            </Text>
          </Flex>
          <form action={pause.action}>
            <input name="id" type="hidden" value={id} />
            <input name="paused" type="hidden" value={String(paused)} />
            <Flex
              {...ROW}
              aria-busy={pause.pending}
              as="button"
              disabled={pause.pending}
              type="submit"
            >
              {rowBody(
                paused ? 'play' : 'pause',
                pauseLabel(paused, pause.pending),
                false,
                pause.pending,
              )}
            </Flex>
          </form>
          <Flex {...ROW} as={Link} props={{ href: `/monitors/${id}/edit` }}>
            {rowBody('pencil-simple', '수정')}
          </Flex>
          <Flex {...ROW} as={Link} props={{ href: `/monitors/new?copy=${id}` }}>
            {rowBody('copy', '복제')}
          </Flex>
          <Flex
            {...ROW}
            as="button"
            disabled={pause.pending}
            onClick={remove}
            type="button"
          >
            {rowBody('trash', '삭제', true, pause.pending)}
          </Flex>
        </VStack>
      </Box>
      <PauseToast {...pause.result} />
    </>
  )
}
