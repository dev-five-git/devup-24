import type { Metadata } from 'next'

import { GlobalStyles } from '@/components/common/GlobalStyles'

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
      <body>
        <GlobalStyles />
        {children}
      </body>
    </html>
  )
}
