/** Digits whose Korean name ends in a consonant: 영, 일, 삼, 육, 칠, 팔. */
const CLOSED_DIGIT = /[013678]$/

/** The particle a word takes: 'closed' after a final consonant, 'open' after a vowel or a letter. */
export function particle<T extends string>(
  word: string,
  closed: T,
  open: T,
): T {
  // What is read last: '위키(내부)' ends in 부.
  const end = /[가-힣a-z\d](?=[^가-힣a-z\d]*$)/i.exec(word)?.[0] ?? ''
  const code = end.charCodeAt(0) - 0xac00
  return CLOSED_DIGIT.test(end) || (code >= 0 && code % 28 > 0) ? closed : open
}

/** A version with the subject particle its last digit takes: 'v0.1.1이', 'v0.1.2가'. */
export function versionSubject(version: string): string {
  return `v${version}${particle(version, '이', '가')}`
}
