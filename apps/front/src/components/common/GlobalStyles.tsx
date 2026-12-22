'use client'

import { globalCss } from '@devup-ui/react'
import { resetCss } from '@devup-ui/reset-css'

resetCss()

// Pretendard 1.3.9 variable (SIL OFL 1.1, public/fonts/Pretendard-LICENSE.txt), self-hosted for offline installs.
globalCss({
  fontFaces: [
    {
      fontDisplay: 'swap',
      fontFamily: 'Pretendard',
      fontStyle: 'normal',
      fontWeight: '45 920',
      src: "url('/fonts/PretendardVariable.woff2') format('woff2-variations')",
    },
  ],
})
globalCss({
  body: {
    fontFamily:
      'Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    // Korean breaks between words, not inside them ('[시험 보내기]로', 검수 23:37); a long
    // address with no spaces still wraps instead of overflowing.
    overflowWrap: 'break-word',
    wordBreak: 'keep-all',
  },
  // The reset makes every dialog absolute: a window opened on a scrolled page came up at its top
  // out of sight, and a sheet on its way in or out made the page longer. Not only :modal, which
  // a dialog stops being as it starts to leave.
  dialog: { position: 'fixed' },
  // The reset draws a placeholder at 54%: $sub came out at 2.3:1. The element is named to win over it.
  'input::placeholder, textarea::placeholder': { opacity: '1' },
})

/**
 * The global styles, rendered by the root layout on every page. They live in a client module on
 * purpose: with singleCss the one devup-ui stylesheet reaches a page only as the CSS of a client
 * component on it, so a page built from Server Components alone (09-6-2 없는 주소) came out
 * unstyled (devup-ui#1173).
 */
export function GlobalStyles() {
  return null
}
