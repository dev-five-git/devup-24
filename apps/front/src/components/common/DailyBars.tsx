'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import { type KeyboardEvent, type PointerEvent, useState } from 'react'

import { VisuallyHidden } from '@/components/common/VisuallyHidden'

export interface DayBar {
  date: string
  /** "11월 3일 · 가용률 99.79%". */
  title: string
  /** "장애 3분 (09:12~09:15)", or null on a quiet day. */
  detail: string | null
  /** down and maintenance are for the public page (09): an outage going on, a 점검 day. */
  tone: 'up' | 'incident' | 'down' | 'maintenance' | 'empty'
}

/**
 * 하루 막대 (SCR-04-5 11:10875): one bar a day, orange on days with an outage. Pointing or the
 * arrow keys pick a day and show its balloon (명세 11:11605). `still`: a picture, for a page without
 * scripts; the browser itself shows a day's words over its bar.
 */
export function DailyBars({
  axis = true,
  bars,
  first,
  height = '24px',
  label,
  still = false,
}: {
  /** The 첫날 … 오늘 line under the bars; the public page draws its own (09). */
  axis?: boolean
  bars: DayBar[]
  /** 24px on 04 감시 상세, 32px on the public page (09). */
  height?: '24px' | '32px'
  /** "8월 9일": the left end of the axis; the right end reads 오늘. */
  first: string
  label: string
  still?: boolean
}) {
  const [active, setActive] = useState<number | null>(null)
  const shown = active === null ? undefined : bars[active]
  const gap = bars.length > 30 ? 2 : 4

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const last = bars.length - 1
    const current = active ?? last
    const next: Record<string, number> = {
      ArrowLeft: Math.max(0, current - 1),
      ArrowRight: Math.min(last, current + 1),
      End: last,
      Home: 0,
    }
    if (event.key in next) {
      event.preventDefault()
      setActive(next[event.key])
    } else if (event.key === 'Escape') setActive(null)
  }

  function clear() {
    setActive(null)
  }

  function pick(event: PointerEvent<HTMLDivElement>) {
    const index = (event.target as HTMLElement).dataset.index
    if (index !== undefined) setActive(Number(index))
  }

  return (
    <Box pos="relative">
      <Flex
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        aria-label={label}
        aria-roledescription={still ? undefined : '막대 그래프'}
        borderRadius="4px"
        gap={`${gap}px`}
        h={height}
        onBlur={clear}
        onKeyDown={key}
        onPointerLeave={clear}
        onPointerMove={pick}
        role={still ? 'img' : 'application'}
        tabIndex={still ? undefined : 0}
      >
        {bars.map((bar, i) => (
          <Box
            key={bar.date}
            bg={
              {
                down: '$statusDownBar',
                empty: '$statusEmptyBar',
                incident: '$statusPendingBar',
                maintenance: '$statusMaintenanceBar',
                up: '$statusUpBar',
              }[bar.tone]
            }
            borderRadius="2px"
            data-index={i}
            flex="1"
            outline={active === i ? 'solid 2px $primary' : undefined}
            outlineOffset="1px"
            title={
              still
                ? [bar.title, bar.detail].filter(Boolean).join(' · ')
                : undefined
            }
          />
        ))}
      </Flex>
      {shown && active !== null && (
        // Beside the picked bar, centred on it (11:10875): left of a bar in the right half,
        // right of one in the left half, so it never covers the 기간 tabs above.
        <Box
          bg="$inverse"
          borderRadius="8px"
          left={
            active < bars.length / 2
              ? `calc((100% + ${gap}px) * ${(active + 1) / bars.length} - ${gap}px + 8px)`
              : undefined
          }
          pointerEvents="none"
          pos="absolute"
          px="12px"
          py="10px"
          right={
            active < bars.length / 2
              ? undefined
              : `calc(100% - (100% + ${gap}px) * ${active / bars.length} + 8px)`
          }
          top={height === '32px' ? '16px' : '12px'}
          transform="translateY(-50%)"
          zIndex="1"
        >
          <Text
            color="$textInverse"
            display="block"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
          >
            {shown.title}
          </Text>
          {shown.detail && (
            <Text
              color="$inverseSub"
              display="block"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
            >
              {shown.detail}
            </Text>
          )}
        </Box>
      )}
      {axis && (
        <Flex justifyContent="space-between" mt="8px">
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
          >
            {first}
          </Text>
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
          >
            오늘
          </Text>
        </Flex>
      )}
      {!still && (
        <VisuallyHidden as="output">
          {shown ? [shown.title, shown.detail].filter(Boolean).join(' ') : ''}
        </VisuallyHidden>
      )}
    </Box>
  )
}
