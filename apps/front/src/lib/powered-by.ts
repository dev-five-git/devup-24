import { headers } from 'next/headers'

import { PLAIN_HEADER } from './visitor-headers'

/**
 * Whether a notice in place of a page (09-6-2, 09-6-3) says Powered by Devup24: at a 자체 도메인 as
 * the page there does, else always. At the install's own address one without it would tell of a
 * page that is not published yet (유진 12/23).
 */
export async function saysPoweredBy(): Promise<boolean> {
  return !(await headers()).get(PLAIN_HEADER)
}
