'use client'

import { Box, Text, VStack } from '@devup-ui/react'
import { useEffect, useId, useRef, useState } from 'react'

import { TextLink } from '@/components/common/TextLink'

/**
 * 첫 실패 이유 of 장애 상세 (명세 31:57640): three lines, as a TXT value may be over 800 letters
 * long and would push the records out of a phone. Only when it is longer, [모두 보기] opens it in
 * place: this is where the whole of it is.
 */
export function FirstReason({ children }: { children: string }) {
  const [open, setOpen] = useState(false)
  const [long, setLong] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const id = useId()
  useEffect(() => {
    const text = box.current
    // Open, nothing is cut: it was longer when it was folded.
    if (!text || open) return
    const look = () => setLong(text.scrollHeight > text.clientHeight + 1)
    look()
    const watch = new ResizeObserver(look)
    watch.observe(text)
    return () => watch.disconnect()
  }, [open])
  return (
    <VStack alignItems="flex-start" minW="0">
      <Text
        ref={box}
        color="$textDefault"
        display="-webkit-box"
        // As it came: the font draws the x of 8x9 as a multiplication sign.
        fontVariantLigatures="none"
        id={id}
        overflow="hidden"
        overflowWrap="anywhere"
        typography="devup24Body14Regular"
        WebkitBoxOrient="vertical"
        WebkitLineClamp={open ? 'none' : '3'}
        wordBreak="keep-all"
      >
        {children}
      </Text>
      {long && (
        // As [받은 내용 보기]: its hit area is higher than its line.
        <Box mb="-6px" mx="-2px">
          <TextLink
            aria-controls={id}
            aria-expanded={open}
            icon={open ? 'caret-up' : 'caret-down'}
            onClick={() => setOpen(!open)}
            size="touch"
          >
            {open ? '접기' : '모두 보기'}
          </TextLink>
        </Box>
      )}
    </VStack>
  )
}
