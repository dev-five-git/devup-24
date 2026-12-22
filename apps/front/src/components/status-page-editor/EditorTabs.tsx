import { Tabs } from '@/components/common/Tabs'

/** 내용 · 장애 공지 tabs of 08-2 (11:17869, 11:19865). */
export function EditorTabs({
  id,
  current,
}: {
  id: number
  current: 'content' | 'notices'
}) {
  const content = `/status-pages/${id}`
  const notices = `${content}/notices`
  return (
    <Tabs
      current={current === 'content' ? content : notices}
      label="상태 페이지 편집"
      tabs={[
        { href: content, label: '내용' },
        { href: notices, label: '장애 공지' },
      ]}
    />
  )
}
