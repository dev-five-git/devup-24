'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { usePathname } from 'next/navigation'

import { Link } from '@/components/common/Link'
import { Select } from '@/components/common/Select'
import { useMove } from '@/lib/useMove'

export interface DocsChapters {
  title: string
  entries: { href: string; label: string; count?: number }[]
}

/**
 * The chapters of the API 문서 (14 99:23142): beside the text from 1280, staying in view, and one
 * field to pick from under that (14-M).
 */
export function DocsNav({ chapters }: { chapters: DocsChapters[] }) {
  const pathname = usePathname()
  const move = useMove()
  return (
    <>
      <VStack
        alignSelf="flex-start"
        aria-label="API 문서 차례"
        as="nav"
        display={['none', null, null, null, 'flex']}
        flexShrink="0"
        gap="16px"
        maxH="calc(100dvh - 48px)"
        overflowY="auto"
        pos="sticky"
        top="24px"
        w="200px"
      >
        {chapters.map((c) => (
          <VStack key={c.title} gap="2px">
            <Text
              color="$sub"
              px="12px"
              py="4px"
              typography="devup24Caption12SemiBold"
            >
              {c.title}
            </Text>
            {c.entries.map((e) => {
              const current = e.href === pathname
              return (
                <Flex
                  key={e.href}
                  _focusVisible={{
                    outline: '2px solid $ring',
                    outlineOffset: '-2px',
                  }}
                  alignItems="center"
                  as={Link}
                  borderRadius="8px"
                  color="$textDefault"
                  flexShrink="0"
                  h="36px"
                  justifyContent="space-between"
                  props={{
                    'aria-current': current ? 'page' : undefined,
                    href: e.href,
                  }}
                  px="12px"
                  selectors={{
                    '&:hover:not([aria-current=page]):not(:active)': {
                      bg: '$muted',
                    },
                    '&:active:not([aria-current=page])': { bg: '$pressed' },
                    '&[aria-current=page]': {
                      bg: '$primarySubtle',
                      color: '$primary',
                    },
                  }}
                  textDecoration="none"
                >
                  <Text
                    typography={
                      current ? 'devup24Body14SemiBold' : 'devup24Body14Medium'
                    }
                  >
                    {e.label}
                  </Text>
                  {e.count !== undefined && (
                    <Text
                      color={current ? '$primary' : '$sub'}
                      typography="devup24Caption12Medium"
                    >
                      {e.count}
                    </Text>
                  )}
                </Flex>
              )
            })}
          </VStack>
        ))}
      </VStack>
      <Box display={['block', null, null, null, 'none']}>
        <Select
          aria-label="API 문서 차례"
          onChange={(event) => move(event.currentTarget.value)}
          tall
          value={pathname}
          w="100%"
        >
          {chapters.map((c) => (
            <optgroup key={c.title} label={c.title}>
              {c.entries.map((e) => (
                <option key={e.href} value={e.href}>
                  {e.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Box>
    </>
  )
}
