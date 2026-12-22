import NextLink from 'next/link'
import type { ComponentProps } from 'react'

/**
 * next/link that fetches a page only once it is pressed. The screens refresh every second or so
 * (LiveStatus), and after each refresh next/link fetches the page behind every link in view again:
 * an open dashboard made the server draw 147 pages in 20 seconds. A link pressed while it was being
 * fetched that way sometimes did not open either.
 */
export function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />
}
