import type { TestLine } from '@/app/(admin)/monitors/form-state'

/**
 * The line under the headline: what the check saw, when it ran, and that nothing is saved.
 * "14:05:41에 한 번 접속해 본 결과입니다." stands alone; after a sentence it joins with 이며
 * (05-3 11:11817, 05-5 11:12756). Port and Ping say what happened instead of when.
 */
export function resultNote(test: TestLine, time: string): string {
  const unsaved = '아직 저장되지 않았습니다.'
  if (!test.verb) return [test.lead, unsaved].filter(Boolean).join(' ')
  const ran = `${time}에 한 번 ${test.verb}해 본 결과`
  return test.lead
    ? `${test.lead} ${ran}이며 ${unsaved}`
    : `${ran}입니다. ${unsaved}`
}
