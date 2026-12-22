'use client'

import { Box, Flex } from '@devup-ui/react'
import { useCallback } from 'react'

import { Link } from '@/components/common/Link'

type Tab = 'content' | 'notices'

/**
 * The tabs just taken off the screen. The two pages draw their own, so a pressed tab goes away
 * with its page and the keyboard would start over at the top of the next.
 */
let left: { id: number; tab: Tab } | null = null

/** 내용 · 장애 공지 tabs of 08-2 (11:17869, 11:19865): links, the current one underlined. */
export function EditorTabs({ id, current }: { id: number; current: Tab }) {
  const tabs = [
    { href: `/status-pages/${id}`, key: 'content', label: '내용' },
    { href: `/status-pages/${id}/notices`, key: 'notices', label: '장애 공지' },
  ] as const
  // From one tab to the other the focus goes along to the one now open (검수 17:36). The old
  // tabs leave and the new ones come in one commit; anything later is another visit.
  const drawn = useCallback(
    (nav: HTMLElement) => {
      if (left?.id === id && left.tab !== current)
        nav.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
      return () => {
        left = { id, tab: current }
        setTimeout(() => {
          left = null
        })
      }
    },
    [id, current],
  )
  return (
    <Flex
      ref={drawn}
      aria-label="상태 페이지 편집"
      as="nav"
      borderBottom="solid 1px $borderDefault"
      gap="24px"
    >
      {tabs.map((t) => {
        const on = t.key === current
        return (
          <Box
            key={t.key}
            _focusVisible={{
              outline: '2px solid $ring',
              outlineOffset: '-2px',
            }}
            _hover={{ color: on ? '$primary' : '$title' }}
            alignItems="center"
            as={Link}
            borderBottom={on ? 'solid 2px $primary' : 'solid 2px transparent'}
            color={on ? '$primary' : '$sub'}
            display="flex"
            h="44px"
            mb="-1px"
            props={{ 'aria-current': on ? 'page' : undefined, href: t.href }}
            textDecoration="none"
            typography={on ? 'devup24Body14SemiBold' : 'devup24Body14Medium'}
          >
            {t.label}
          </Box>
        )
      })}
    </Flex>
  )
}
