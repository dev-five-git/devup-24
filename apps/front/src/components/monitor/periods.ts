export type Period = '24h' | '7d' | '30d' | '90d'

export const PERIODS: { value: Period; label: string; days: number }[] = [
  { days: 1, label: '24시간', value: '24h' },
  { days: 7, label: '7일', value: '7d' },
  { days: 30, label: '30일', value: '30d' },
  { days: 90, label: '90일', value: '90d' },
]

export function periodOf(value: string | undefined): Period {
  return PERIODS.some((p) => p.value === value) ? (value as Period) : '24h'
}
