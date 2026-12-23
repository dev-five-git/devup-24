import { Tabs } from '@/components/common/Tabs'

const TABS = [
  { href: '/settings', label: '일반' },
  { href: '/settings/security', label: '보안' },
  { href: '/settings/data', label: '데이터' },
  { href: '/settings/config', label: '설정 파일' },
] as const

/** 설정's parts (명세 31:38935). 정보 comes with its page (검수 18:46). */
export function SettingsTabs({
  current,
}: {
  current: (typeof TABS)[number]['href']
}) {
  return <Tabs current={current} label="설정" tabs={TABS} />
}
