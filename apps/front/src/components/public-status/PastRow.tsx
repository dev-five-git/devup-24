'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import { type ElementType, type ReactNode, useId, useState } from 'react'

import { Icon } from '@/components/common/Icon'

/**
 * 지난 장애 or 지난 점검, one line (4:2825, 09-8 66:60152): day, title, how it ended; it opens. In a
 * 정적 상태 페이지 (`copy`) it does so without a script, as a <details>.
 */
export function PastRow({
  day,
  title,
  ended,
  maintenance = false,
  copy = false,
  children,
}: {
  /** "11월 6일" */
  day: string
  title: string
  /** "해결 · 9분", "끝남 · 32분" */
  ended: string
  /** 지난 점검: blue, with the wrench. */
  maintenance?: boolean
  copy?: boolean
  /** What opening it shows. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const tag = (copy ? 'summary' : 'button') as ElementType
  const head = (
    <Flex
      _active={{ bg: '$muted' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
      _hover={{ bg: '$subtle' }}
      alignItems="center"
      appearance="none"
      as={tag}
      bg="transparent"
      border="none"
      color="inherit"
      cursor="pointer"
      flexWrap={['wrap', null, 'nowrap']}
      gap={['8px', null, '16px']}
      props={
        copy
          ? {}
          : {
              'aria-controls': id,
              'aria-expanded': open,
              onClick: () => setOpen(!open),
              type: 'button',
            }
      }
      px={['16px', null, '24px']}
      py="16px"
      selectors={{ '&::-webkit-details-marker': { display: 'none' } }}
      textAlign="left"
      w="100%"
    >
      <Flex flexShrink="0" w={['auto', null, '96px']}>
        <Text color="$sub" typography="devup24Body14Medium" whiteSpace="pre">
          {day}
        </Text>
      </Flex>
      <Text
        color="$title"
        flex="1"
        minW={['100%', null, '0']}
        order={[1, null, 0]}
        overflowWrap="break-word"
        textWrap="pretty"
        typography="devup24Body16Medium"
        wordBreak="keep-all"
      >
        {title}
      </Text>
      <Flex
        alignItems="center"
        bg={maintenance ? '$statusMaintenanceBg' : '$statusUpBg'}
        borderRadius="999px"
        flexShrink="0"
        gap="4px"
        pl="10px"
        pr="12px"
        py="4px"
      >
        <Icon
          bg={maintenance ? '$statusMaintenanceFg' : '$statusUpFg'}
          name={maintenance ? 'wrench-fill' : 'check-circle-fill'}
          size="16px"
        />
        <Text
          color={maintenance ? '$statusMaintenanceFg' : '$statusUpFg'}
          typography="devup24Caption12SemiBold"
          whiteSpace="pre"
        >
          {ended}
        </Text>
      </Flex>
      <Box
        flexShrink="0"
        ml={['auto', null, '0']}
        selectors={{
          'details[open] > summary > &': { transform: 'rotate(180deg)' },
        }}
        transform={open ? 'rotate(180deg)' : 'none'}
      >
        <Icon bg="$sub" name="caret-down" size="16px" />
      </Box>
    </Flex>
  )
  const body = (
    <Box pb="20px" px={['16px', null, '24px']}>
      {children}
    </Box>
  )
  return (
    <Box
      _firstChild={{ borderTop: 'none' }}
      as="li"
      borderTop="solid 1px $borderDefault"
    >
      {copy ? (
        <details>
          {head}
          {body}
        </details>
      ) : (
        <>
          {head}
          {/* Always in it: closing needs its height to shrink from. */}
          <Box
            data-motion="expand"
            data-state={open ? 'open' : 'closed'}
            display={open ? 'block' : 'none'}
            id={id}
          >
            {body}
          </Box>
        </>
      )}
    </Box>
  )
}
