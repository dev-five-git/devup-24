'use client'

import { Box } from '@devup-ui/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

/**
 * 폭별 전환 (명세 32:26393): a table wider than its card scrolls sideways inside the card —
 * at any width from 768 up, the PC screen at 1024~1279 too — instead of squeezing its columns
 * until words fold. The first column (이름) stays put (table-scroll.ts), and while more of the
 * table is off to the right the right edge fades, so [수정]·[삭제] read as there.
 *
 * `second` keeps the second column too, `second` px from the left: where the first column is
 * a checkbox (감시 목록, 56) or the state (장애 이력, 96) and the name comes after it.
 * `end` keeps the last column on the right — the row's ⋯ (검수 02:51: [삭제] must not slide
 * out of sight) — and the fade moves to its left edge.
 */
export function TableScroll({
  children,
  second,
  end = false,
}: {
  children: ReactNode
  second?: '56' | '96'
  end?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const scroller = box.current
    if (!scroller) return
    const measure = () =>
      setMore(
        scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1,
      )
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(scroller)
    if (scroller.firstElementChild) watch.observe(scroller.firstElementChild)
    scroller.addEventListener('scroll', measure, { passive: true })
    return () => {
      watch.disconnect()
      scroller.removeEventListener('scroll', measure)
    }
  }, [])
  return (
    <Box pos="relative">
      <Box
        ref={box}
        data-more={more ? '' : undefined}
        data-sticky-end={end ? '' : undefined}
        data-sticky-second={second}
        data-table-scroll=""
        overflowX="auto"
      >
        {children}
      </Box>
      {/* 32px, bg/surface clear to solid (검수 02:51); solid over its last third to read as an edge. */}
      <Box
        aria-hidden
        bg="linear-gradient(to right, transparent, $surface 66%)"
        bottom="0"
        display={more && !end ? 'block' : 'none'}
        pointerEvents="none"
        pos="absolute"
        right="0"
        top="0"
        w="32px"
        zIndex="2"
      />
    </Box>
  )
}
