import { globalCss } from '@devup-ui/react'
import { resetCss } from '@devup-ui/reset-css'
import type { Metadata } from 'next'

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
  },
})

export const metadata: Metadata = {
  title: 'Devup24',
  description: '서비스 상태 확인과 장애 알림',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link
          as="font"
          crossOrigin=""
          href="/fonts/PretendardVariable.woff2"
          rel="preload"
          type="font/woff2"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
