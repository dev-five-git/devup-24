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
