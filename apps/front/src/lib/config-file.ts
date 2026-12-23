import type { ConfirmOptions } from '@/components/common/ConfirmDialog'

/** 설정 파일 (FR-042, SCR-13-5): what the API says of one, in the words of the screen. */

/** 같은 이름이 있을 때. */
export type SameName = 'skip' | 'overwrite'

export interface Counts {
  added: number
  changed: number
  skipped: number
  /** 비밀 값 다시 넣기. */
  secrets: number
}

type Kind = 'monitors' | 'channels' | 'statusPages' | 'maintenances' | 'tags'

export interface Totals extends Record<Kind, Counts> {
  /** Of the added monitors. */
  paused: number
  /** A saved secret is replaced by one of the file (13-5-6-2). */
  replacesSecrets: boolean
}

export interface CheckedPlan {
  skip: Totals
  overwrite: Totals
  renamed: { from: string; to: string }[]
  unclear: {
    of: 'monitor' | 'channel' | 'maintenance'
    name: string
    count: number
  }[]
  leftOut: { title: string; why: 'over' | 'goingOn' | 'noTargets' }[]
  fingerprint: string
}

export interface CheckedFile {
  customerName: string
  plan?: CheckedPlan | null
}

export interface Named {
  id: number
  name: string
}

export interface ImportedFile {
  customerId: number
  customerName: string
  createdCustomer: boolean
  totals: Totals
  heartbeats: Named[]
  logos: Named[]
}

const KINDS: { key: Kind; label: string }[] = [
  { key: 'monitors', label: '감시 대상' },
  { key: 'channels', label: '알림 채널' },
  { key: 'statusPages', label: '상태 페이지' },
  { key: 'maintenances', label: '점검 일정' },
  { key: 'tags', label: '태그' },
]

/** '추가 4', '건너뜀 6': only what there is, or '변경 없음'. */
function counted(c: Counts): string[] {
  const parts = [
    c.added && `추가 ${c.added}`,
    c.changed && `변경 ${c.changed}`,
    c.skipped && `건너뜀 ${c.skipped}`,
    c.secrets && `비밀 값 다시 넣기 ${c.secrets}`,
  ].filter((part) => part !== 0)
  return parts.length ? parts : ['변경 없음']
}

const LEFT_OUT = {
  goingOn: '지금 진행 중이라',
  noTargets: '점검할 대상이 없어',
  over: '이미 끝난 점검이라',
}

/** Those of one title and one reason are one line. */
function leftOutNotes(leftOut: CheckedPlan['leftOut']): string[] {
  const lines: (CheckedPlan['leftOut'][number] & { count: number })[] = []
  for (const { title, why } of leftOut) {
    const same = lines.find((l) => l.title === title && l.why === why)
    if (same) same.count += 1
    else lines.push({ count: 1, title, why })
  }
  return lines.map(
    (l) => `‘${l.title}’ ${l.count}개는 ${LEFT_OUT[l.why]} 건너뜁니다`,
  )
}

/** The small lines under the numbers of a kind (13-5-5, 명세 31:38965). */
function notesOf(kind: Kind, plan: CheckedPlan, how: SameName): string[] {
  const overwriting = how === 'overwrite'
  const unclear = (of: string) =>
    overwriting
      ? plan.unclear
          .filter((u) => u.of === of)
          .map(
            (u) =>
              `‘${u.name}’ ${u.count}개는 같은 이름이 여러 개라 건너뜁니다`,
          )
      : []
  switch (kind) {
    case 'monitors':
      return [
        ...(plan[how].paused
          ? [`${plan[how].paused}개는 일시 정지한 채로 추가됩니다`]
          : []),
        ...unclear('monitor'),
      ]
    case 'channels':
      return unclear('channel')
    case 'statusPages':
      return plan.renamed.map(
        (r) => `${r.from} → ${r.to} (다른 고객이 쓰는 주소라 바꿉니다)`,
      )
    case 'maintenances':
      return [
        ...leftOutNotes(
          // Not overwriting, the one that goes on is one more of the same name.
          plan.leftOut.filter((l) => overwriting || l.why !== 'goingOn'),
        ),
        ...unclear('maintenance'),
      ]
    default:
      return []
  }
}

export interface PlanRow {
  key: Kind
  label: string
  counts: string[]
  notes: string[]
}

/** 반영 전 확인 (13-5-2). */
export function planRows(plan: CheckedPlan, how: SameName): PlanRow[] {
  return KINDS.map(({ key, label }) => ({
    counts: counted(plan[how][key]),
    key,
    label,
    notes: notesOf(key, plan, how),
  }))
}

export function sum(t: Totals, of: 'added' | 'changed' | 'skipped'): number {
  return KINDS.reduce((all, { key }) => all + t[key][of], 0)
}

/** 추가 9 · 변경 4 · 건너뜀 3 (13-5-8). */
export function sumLine(t: Totals): string {
  return counted({
    added: sum(t, 'added'),
    changed: sum(t, 'changed'),
    secrets: 0,
    skipped: sum(t, 'skipped'),
  }).join(' · ')
}

/** The question before 덮어쓰기 (13-5-6, 13-5-6-2). */
export function overwriteQuestion(t: Totals): ConfirmOptions {
  const changed = KINDS.filter(({ key }) => t[key].changed).map(
    ({ key, label }) => `${label} ${t[key].changed}개`,
  )
  const last = changed.pop() ?? ''
  const what = changed.length ? `${changed.join(', ')}와 ${last}` : last
  return {
    body: t.replacesSecrets
      ? `이름이 같은 ${what}의 설정이 저장된 비밀 값까지 파일대로 바뀌고, 되돌릴 수 없습니다. 지금 설정을 남겨 두려면 비밀 값도 넣어 먼저 내보내 주세요. 파일에 없는 것은 지우지 않고, 확인 기록도 그대로입니다.`
      : `이름이 같은 ${what}의 설정이 파일대로 바뀌고, 되돌릴 수 없습니다. 지금 설정을 남겨 두려면 먼저 내보내 주세요. 파일에 없는 것은 지우지 않고, 확인 기록과 저장된 비밀 값도 그대로입니다.`,
    cancelLabel: '취소',
    confirmLabel: '덮어쓰기',
    danger: true,
    title: `${sum(t, 'changed')}개를 덮어쓸까요?`,
  }
}

export const FILE_MAX = 5 * 1024 * 1024

/** Why a chosen file is not even read, or null. */
export function refusedFile(file: { name: string; size: number }) {
  if (!/\.(ya?ml|json)$/i.test(file.name))
    return '.yaml, .yml, .json 파일만 올릴 수 있습니다'
  if (file.size > FILE_MAX)
    return `5MB가 넘는 파일은 올릴 수 없습니다 (${(file.size / 1024 / 1024).toFixed(1)}MB). Devup24에서 내보낸 설정 파일인지 확인해 주세요.`
  return null
}
