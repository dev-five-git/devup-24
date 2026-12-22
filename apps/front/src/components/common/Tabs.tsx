import { Box, Flex } from '@devup-ui/react'

import { Link } from './Link'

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
  return (
    <Flex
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
              outlineOffset: '-2px',
            }}
            _hover={{ color: on ? '$primary' : '$title' }}
            alignItems="center"
            aria-current={on ? 'page' : undefined}
            as={Link}
            borderBottom={on ? 'solid 2px $primary' : 'solid 2px transparent'}
            color={on ? '$primary' : '$sub'}
            display="flex"
            h="44px"
            mb="-1px"
            props={{ href: t.href }}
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
