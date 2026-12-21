/**
 * Where the screens are served from: '' for an install, '/devup-24' for the 체험판 on GitHub Pages
 * (basePath from DEVUP24_BASE_PATH at build, which vinext defines for every bundle). next/link and
 * the router add it themselves; plain paths to public files and requests from the browser go
 * through withBase.
 */
export const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH ?? ''

export function withBase(path: string): string {
  return BASE_PATH + path
}

/**
 * A link's href as rendered (with the base path) back to the app's path, for router.push: the
 * router adds the base itself, so passing the rendered one doubled it (체험판 응답 시간 tabs went
 * to /devup-24/devup-24/…, 대표 02:04).
 */
export function withoutBase(href: string): string {
  const path = href.replace(new RegExp(`^${BASE_PATH}(?=/|\\?|$)`), '')
  return path.startsWith('/') ? path : `/${path}`
}
