'use client'

import { Box, Flex } from '@devup-ui/react'
import { useCallback } from 'react'

import { Link } from './Link'

/**
 * The tabs just taken off the screen. Pages that are tabs of each other draw their own, so a
 * pressed tab goes away with its page and the keyboard would start over at the top of the next.
 * Its address tells whether the new ones are its own: another page's tabs lead elsewhere. It is
 * the link's own, which has the base path before the href given (체험판: /devup-24).
 */
let left: string | null = null

/** Tabs that are links, each a page of its own; the current one is underlined (31:34255). */
export function Tabs({
  label,
  tabs,
  current,
}: {
  /** What they are the parts of, for screen readers. */
  label: string
  tabs: readonly { href: string; label: string }[]
  /** The href of the open one. */
  current: string
}) {
  // From one tab to the other the focus goes along to the one now open (검수 17:36). The old
  // tabs leave and the new ones come in one commit; anything later is another visit.
  const drawn = useCallback(
    (nav: HTMLElement) => {
      const links = [...nav.querySelectorAll('a')]
      const open = links.find((a) => a.getAttribute('href')?.endsWith(current))
      const address = open?.getAttribute('href') ?? null
      if (
        left !== address &&
        links.some((a) => a.getAttribute('href') === left)
      )
        open?.focus()
      return () => {
        left = address
        setTimeout(() => {
          left = null
        })
      }
    },
    [current],
  )
  return (
    <Flex
      ref={drawn}
      aria-label={label}
      as="nav"
      borderBottom="solid 1px $borderDefault"
      gap="24px"
    >
      {tabs.map((t) => {
        const on = t.href === current
        return (
          <Box
            key={t.href}
            _focusVisible={{
              outline: '2px solid $ring',
              outlineOffset: '2px',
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
