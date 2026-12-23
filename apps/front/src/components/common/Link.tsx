'use client'

import NextLink from 'next/link'
import { type ComponentProps, useContext } from 'react'

import { MoveContext, type MoveOptions } from '@/lib/useMove'

export type LinkProps = Omit<
  ComponentProps<typeof NextLink>,
  'href' | 'onNavigate' | 'prefetch'
> & { href: string } & Pick<MoveOptions, 'keep'>

/**
 * next/link for this app. On the signed-in screens the page is opened by useSureMove, and nothing
 * is fetched before the link is pressed: they refresh every second or so, and after each refresh
 * next/link would fetch the page behind every link in view again (an open dashboard made the
 * server draw 147 pages in 20 seconds).
 */
export function Link({ keep, ...props }: LinkProps) {
  const move = useContext(MoveContext)
  const { href, replace, scroll } = props
  return (
    <NextLink
      {...props}
      onNavigate={
        move && href.startsWith('/')
          ? (event) => {
              event.preventDefault()
              move(href, { keep, replace, scroll })
            }
          : undefined
      }
      prefetch={false}
    />
  )
}
