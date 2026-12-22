import type { Metadata } from 'next'

import { BASE_PATH } from './base-path'
import { requestOrigin } from './origin'

export const APP_NAME = 'Devup24'

const DESCRIPTION = '서비스 상태 확인과 장애 알림'

/** What a shared link shows over its title (Figma 51:50523). */
const SHARED_PICTURE = {
  alt: `${APP_NAME}, ${DESCRIPTION}`,
  height: 630,
  url: '/brand/devup24-og-1200x630.png',
  width: 1200,
}

/**
 * What every screen starts from: '장애 이력 · Devup24' in the tab, and a title, a line and a
 * picture where its link is shared. Pictures need a whole address there, so it is the one the
 * visitor opened (an install has no address of its own).
 */
export async function siteMetadata(): Promise<Metadata> {
  const address = (await requestOrigin()) + BASE_PATH
  return {
    applicationName: APP_NAME,
    description: DESCRIPTION,
    metadataBase: URL.canParse(address) ? new URL(address) : null,
    openGraph: {
      images: [SHARED_PICTURE],
      locale: 'ko_KR',
      siteName: APP_NAME,
      type: 'website',
    },
    title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
    twitter: { card: 'summary_large_image' },
  }
}

/** Screens behind the login stay out of search results; the 체험판 (under a path) is to be found. */
export const PRIVATE_SCREEN: Metadata = {
  robots: BASE_PATH ? undefined : { follow: false, index: false },
}
