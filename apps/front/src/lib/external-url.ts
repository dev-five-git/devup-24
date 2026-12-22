/** 주소에 경로가 붙었을 때 (13-7-5 31:37192). */
export const HAS_PATH =
  'https://도메인(:포트)까지만 넣어 주세요. 뒤에 경로는 쓸 수 없습니다.'
export const NOT_AN_ADDRESS =
  'https:// 또는 http://로 시작하는 주소를 넣어 주세요.'

/** What is typed as it is kept: no spaces around it and no / at its end. */
export function tidyAddress(text: string): string {
  return text.trim().replace(/\/+$/, '')
}

/** Why the address cannot be used; null when it can. The API holds the same rule. */
export function addressError(text: string): string | null {
  const address = tidyAddress(text)
  if (!/^https?:\/\/[^/?#\s@]+/i.test(address)) return NOT_AN_ADDRESS
  return /^https?:\/\/[^/?#\s@]+$/i.test(address) ? null : HAS_PATH
}
