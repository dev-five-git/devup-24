'use client'

import { Center, Flex, Text } from '@devup-ui/react'
import { type MouseEvent, type ReactNode, useTransition } from 'react'

import { Link } from '@/components/common/Link'
import { withoutBase } from '@/lib/base-path'
import { useMove } from '@/lib/useMove'

import { KEPT, monitorHref, type MonitorView } from './address'
import { ChartPanel } from './ChartPanel'
import { type Period, PERIODS } from './periods'

export interface ResponseSwitchProps {
  monitorId: number
  period: Period
  /** What the list under the graph shows: another period leaves it as it is. */
  list?: Omit<MonitorView, 'period'>
  /** The graph of `period`, rendered on the server. */
  children: ReactNode
}

/**
 * Title and 기간 tabs of 응답 시간 (SCR-04 4:3905): links, so each period has its own address; while the
 * picked period loads, the grey face stands in for the graph (명세 11:11605).
 */
export function ResponseSwitch({
  monitorId,
  period,
  list,
  children,
}: ResponseSwitchProps) {
  const move = useMove()
  const [pending, startTransition] = useTransition()

  function pick(event: MouseEvent<HTMLAnchorElement>) {
    // Let the browser handle new tabs and windows.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0)
      return
    event.preventDefault()
    const href = withoutBase(event.currentTarget.getAttribute('href') ?? '')
    startTransition(() => move(href, { keep: KEPT.period, scroll: false }))
  }

  return (
    <>
      {/* Mobile 360: the tabs go under the title, across the card (04-M 11:11364). */}
      <Flex
        alignItems={['stretch', null, 'center']}
        flexDir={['column', null, 'row']}
        gap={['12px', null, '0']}
      >
        <Text
          as="h3"
          color="$title"
          flex="1"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          응답 시간
        </Text>
        <Flex
          aria-label="기간"
          as="nav"
          bg="$muted"
          borderRadius="8px"
          gap="2px"
          p="2px"
          w={['100%', null, 'auto']}
        >
          {PERIODS.map((p) => (
            <Center
              key={p.value}
              _focusVisible={{
                outline: '2px solid $ring',
                outlineOffset: '2px',
              }}
              as={Link}
              borderRadius="6px"
              color="$sub"
              flex={['1', null, 'none']}
              h={['40px', null, null, '32px']}
              props={{
                'aria-current': p.value === period ? 'page' : undefined,
                href: monitorHref(monitorId, { ...list, period: p.value }),
                onClick: pick,
                scroll: false,
              }}
              px={['8px', null, '14px']}
              selectors={{
                '&:hover:not([aria-current=page])': { color: '$title' },
                '&[aria-current=page]': {
                  bg: '$surface',
                  boxShadow: '0 1px 2px 0 #00000014',
                  color: '$title',
                },
              }}
              textDecoration="none"
            >
              <Text
                typography={
                  p.value === period
                    ? 'devup24Body14SemiBold'
                    : 'devup24Body14Medium'
                }
                whiteSpace="pre"
              >
                {p.label}
              </Text>
            </Center>
          ))}
        </Flex>
      </Flex>
      {pending ? <ChartPanel /> : children}
    </>
  )
}
