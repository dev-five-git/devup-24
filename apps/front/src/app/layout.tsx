import { GlobalStyles } from '@/components/common/GlobalStyles'
import { MOTION_CSS } from '@/components/common/motion'
import { TABLE_SCROLL_CSS } from '@/components/common/table-scroll'
import { withBase } from '@/lib/base-path'
import { siteMetadata } from '@/lib/metadata'

export const generateMetadata = siteMetadata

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
