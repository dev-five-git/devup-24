import type { Metadata } from 'next'

import { BASE_PATH } from './base-path'
import { requestOrigin } from './origin'

export const APP_NAME = 'Devup24'

/** The app icon, what a shared link shows beside its title. */
const SHARED_ICON = {
  alt: APP_NAME,
  height: 512,
  url: '/brand/devup24-icon-512.png',
  width: 512,
}

/**
 * What every screen starts from: '장애 이력 · Devup24' in the tab, and a title, a line and the
 * icon where its link is shared. Pictures need a whole address there, so it is the one the
 * visitor opened (an install has no address of its own).
 */
export async function siteMetadata(): Promise<Metadata> {
  const address = (await requestOrigin()) + BASE_PATH
  return {
    applicationName: APP_NAME,
    description: '서비스 상태 확인과 장애 알림',
    metadataBase: URL.canParse(address) ? new URL(address) : null,
    openGraph: {
      images: [SHARED_ICON],
      locale: 'ko_KR',
      siteName: APP_NAME,
      type: 'website',
    },
    title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
    twitter: { card: 'summary' },
  }
}

/** Screens behind the login stay out of search results; the 체험판 (under a path) is to be found. */
export const PRIVATE_SCREEN: Metadata = {
  robots: BASE_PATH ? undefined : { follow: false, index: false },
}
