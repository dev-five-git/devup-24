/** Digits whose Korean name ends in a consonant: 영, 일, 삼, 육, 칠, 팔. */
const CLOSED_DIGIT = /[013678]$/

/** A version with the subject particle its last digit takes: 'v0.1.1이', 'v0.1.2가'. */
export function versionSubject(version: string): string {
  return `v${version}${CLOSED_DIGIT.test(version) ? '이' : '가'}`
}
