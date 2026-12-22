import { globalCss, ThemeScript } from '@devup-ui/react'
import { resetCss } from '@devup-ui/reset-css'
import type { Metadata } from 'next'

import { Provider } from '@/components/provider'

export const metadata: Metadata = {
  description: 'Devup24 관리자',
  title: { default: 'Devup24 관리자', template: '%s · Devup24 관리자' },
}

resetCss()
globalCss({
  '*': {
    fontFamily: 'Pretendard',
  },
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
          rel="stylesheet"
        />
        <ThemeScript />
      </head>
      <body>
        <Provider>{children}</Provider>
      </body>
    </html>
  )
}
