import type { Metadata } from 'next'

import { GlobalStyles } from '@/components/common/GlobalStyles'
import { MOTION_CSS } from '@/components/common/motion'
import { TABLE_SCROLL_CSS } from '@/components/common/table-scroll'
import { withBase } from '@/lib/base-path'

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
          href={withBase('/fonts/PretendardVariable.woff2')}
          rel="preload"
          type="font/woff2"
        />
        <style>{MOTION_CSS + TABLE_SCROLL_CSS}</style>
      </head>
      <body>
        <GlobalStyles />
        {children}
      </body>
    </html>
  )
}
