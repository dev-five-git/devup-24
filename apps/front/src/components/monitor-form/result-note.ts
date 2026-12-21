import type { TestLine } from '@/app/(admin)/monitors/form-state'

/**
 * The line under the headline (명세 11:13604, every kind): the kind's sentence when it has one
 * ("꺼낸 값이 기대값과 같습니다 (none).", "A 레코드 1개를 받았습니다."), then the two fixed
 * sentences "14:05:41에 시험했습니다. 아직 저장되지 않았습니다."
 */
export function resultNote(test: TestLine, time: string): string {
  return [test.lead, `${time}에 시험했습니다.`, '아직 저장되지 않았습니다.']
    .filter(Boolean)
    .join(' ')
}
