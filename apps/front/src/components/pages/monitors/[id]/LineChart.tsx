'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type KeyboardEvent, type PointerEvent, useState } from 'react'

import { Icon } from '@/components/common/Icon'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { axisTop } from '@/lib/format'

export interface LinePoint {
  /** 0 (left) to 1 (right). */
  x: number
  /** Milliseconds; null breaks the line (a failed check, a day without checks). */
  y: number | null
  /** Balloon first line, e.g. "12:00:12". */
  title: string
  /** Balloon second line, e.g. "성공 · 248ms". */
  detail: string
  ok: boolean
}

/** A stretch of failed checks, 0 to 1 like LinePoint.x. */
export interface ChartBand {
  from: number
  to: number
}

export interface LineChartProps {
  points: LinePoint[]
  ticks: { x: number; label: string }[]
  /** What the chart shows, for screen readers. */
  label: string
  /** Failed checks: a light red column with a dark bar along the bottom (04-2 11:9205). */
  bands?: ChartBand[]
  /** Mobile 360: 164 tall, three lines with only the top value named (04-M 11:11364). */
  compact?: boolean
}

/** PC 280 tall with a 56px value gutter; compact (Mobile 360, 04-M 11:11364) 164 and none. */
const SIZE = {
  compact: { height: 164, gutter: 0 },
  wide: { height: 280, gutter: 56 },
} as const
const AXIS = 24

function path(points: LinePoint[], top: number): string {
  let d = ''
  let pen = false
  for (const p of points) {
    if (p.y === null) {
      pen = false
      continue
    }
    const x = (p.x * 1000).toFixed(1)
    const y = (1000 - (p.y / top) * 1000).toFixed(1)
    d += `${pen ? 'L' : 'M'}${x} ${y} `
    pen = true
  }
  return d.trim()
}

/** Points with no neighbour on the line (a lone day): drawn as a dot, a path cannot show them. */
function lonely(points: LinePoint[]): LinePoint[] {
  return points.filter(
    (p, i) =>
      p.y !== null &&
      (points[i - 1]?.y ?? null) === null &&
      (points[i + 1]?.y ?? null) === null,
  )
}

function area(points: LinePoint[], top: number): string {
  const runs: LinePoint[][] = []
  let run: LinePoint[] = []
  for (const p of points) {
    if (p.y === null) {
      if (run.length) runs.push(run)
      run = []
    } else run.push(p)
  }
  if (run.length) runs.push(run)
  return runs
    .map((r) => {
      const line = path(r, top).replace(/^M/, 'L')
      const first = (r[0].x * 1000).toFixed(1)
      const last = ((r.at(-1)?.x ?? 0) * 1000).toFixed(1)
      return `M${first} 1000 ${line} L${last} 1000 Z`
    })
    .join(' ')
}

/**
 * 응답 시간 그래프 (SCR-04 4:3905): line and light area over dashed 100 ms lines. Pointing or
 * the arrow keys pick a point and show its balloon (명세 11:11605).
 */
export function LineChart({
  points,
  ticks,
  label,
  bands = [],
  compact = false,
}: LineChartProps) {
  const [active, setActive] = useState<number | null>(null)
  const { height, gutter } = SIZE[compact ? 'compact' : 'wide']
  const parts = compact ? 2 : 4
  const top = axisTop(
    points.flatMap((p) => (p.y === null ? [] : [p.y])),
    parts,
  )
  const steps = Array.from({ length: parts + 1 }, (_, i) => (top / parts) * i)
  const shown = active === null ? undefined : points[active]

  function nearest(x: number): number {
    let best = 0
    for (let i = 1; i < points.length; i++)
      if (Math.abs(points[i].x - x) < Math.abs(points[best].x - x)) best = i
    return best
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    if (points.length === 0) return
    const box = event.currentTarget.getBoundingClientRect()
    setActive(nearest((event.clientX - box.left) / box.width))
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (points.length === 0) return
    const last = points.length - 1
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

  function leave() {
    setActive(null)
  }

  return (
    <Box h={`${height}px`} pos="relative">
      {steps.map((value) => (
        <Box
          key={value}
          aria-hidden
          left="0"
          pos="absolute"
          right="0"
          top={`${(1 - value / top) * (height - AXIS)}px`}
        >
          {(!compact || value === top) && (
            <Text
              color="$sub"
              pos="absolute"
              top={compact ? '2px' : '-8px'}
              typography="devup24Caption12Regular"
              whiteSpace="pre"
            >
              {`${value}ms`}
            </Text>
          )}
          <Box
            borderTop={
              value > 0
                ? 'dashed 1px $borderDefault'
                : compact
                  ? 'solid 1px $borderDefault'
                  : 'none'
            }
            left={`${gutter}px`}
            pos="absolute"
            right="0"
          />
        </Box>
      ))}
      <Box
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        aria-label={label}
        aria-roledescription="그래프"
        borderRadius="4px"
        bottom={`${AXIS}px`}
        left={`${gutter}px`}
        onBlur={leave}
        onKeyDown={key}
        onPointerLeave={leave}
        onPointerMove={point}
        pos="absolute"
        right="0"
        role="application"
        tabIndex={0}
        top="0"
      >
        {bands.map((b) => (
          <Box
            key={b.from}
            aria-hidden
            bottom="0"
            left={`${b.from * 100}%`}
            pointerEvents="none"
            pos="absolute"
            top="0"
            w={`max(3px, ${(b.to - b.from) * 100}%)`}
          >
            <Box bg="$statusDownBar" h="100%" opacity="0.24" />
            <Box
              bg="$statusDownBar"
              bottom="0"
              h="6px"
              left="0"
              pos="absolute"
              right="0"
            />
          </Box>
        ))}
        <Box
          as="svg"
          display="block"
          h="100%"
          overflow="visible"
          props={{ preserveAspectRatio: 'none', viewBox: '0 0 1000 1000' }}
          w="100%"
        >
          <path d={area(points, top)} fill="var(--primarySubtle)" />
          <path
            d={path(points, top)}
            fill="none"
            stroke="var(--primary)"
            strokeLinejoin="round"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </Box>
        {lonely(points).map((p) => (
          <Box
            key={p.x}
            aria-hidden
            bg="$primary"
            borderRadius="50%"
            boxSize="6px"
            left={`calc(${p.x * 100}% - 3px)`}
            pointerEvents="none"
            pos="absolute"
            top={`calc(${(1 - (p.y ?? 0) / top) * 100}% - 3px)`}
          />
        ))}
        {shown && shown.y !== null && (
          <>
            <Box
              borderLeft="dashed 1px $sub"
              bottom="0"
              left={`${shown.x * 100}%`}
              pointerEvents="none"
              pos="absolute"
              top="0"
            />
            <Box
              bg="$surface"
              border="solid 2px $primary"
              borderRadius="50%"
              boxSize="10px"
              left={`calc(${shown.x * 100}% - 5px)`}
              pointerEvents="none"
              pos="absolute"
              top={`calc(${(1 - shown.y / top) * 100}% - 5px)`}
            />
          </>
        )}
        {shown && (
          <VStack
            bg="$inverse"
            borderRadius="8px"
            gap="4px"
            left={`${shown.x * 100}%`}
            pointerEvents="none"
            pos="absolute"
            px="12px"
            py="10px"
            top="0"
            transform={
              // Beside the dashed line at the top of the plot (4:3905); left of it near 지금.
              shown.x > 0.8
                ? 'translateX(calc(-100% - 10px))'
                : 'translateX(10px)'
            }
          >
            {/* text/inverse and text/inverseSub: readable on bg/inverse in both themes. */}
            <Text
              color="$inverseSub"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
            >
              {shown.title}
            </Text>
            <Flex alignItems="center" gap="6px">
              <Icon
                bg={shown.ok ? '$statusUpBar' : '$statusDownBar'}
                name={shown.ok ? 'check-circle-fill' : 'x-circle-fill'}
                size="16px"
              />
              <Text
                color="$textInverse"
                typography="devup24Body14SemiBold"
                whiteSpace="pre"
              >
                {shown.detail}
              </Text>
            </Flex>
          </VStack>
        )}
      </Box>
      {ticks.map((t) => (
        <Text
          key={t.label}
          aria-hidden
          bottom="0"
          color="$sub"
          left={`calc(${gutter}px + (100% - ${gutter}px) * ${t.x})`}
          pos="absolute"
          transform={
            t.x >= 1
              ? 'translateX(-100%)'
              : t.x > 0
                ? 'translateX(-50%)'
                : undefined
          }
          typography="devup24Caption12Regular"
          whiteSpace="pre"
        >
          {t.label}
        </Text>
      ))}
      <VisuallyHidden as="output">
        {shown ? `${shown.title} ${shown.detail}` : ''}
      </VisuallyHidden>
    </Box>
  )
}
