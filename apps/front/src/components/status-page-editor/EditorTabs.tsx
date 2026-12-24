import { Tabs } from '@/components/common/Tabs'

/** 내용 · 장애 공지 · 공개 설정 · 정적 내보내기 tabs of 08-2 (11:17869, 11:19865, 31:46399, 30:13710). */
export function EditorTabs({
  id,
  current,
}: {
  id: number
  current: 'content' | 'notices' | 'visibility' | 'static'
}) {
  const content = `/status-pages/${id}`
  const href = {
    content,
    notices: `${content}/notices`,
    static: `${content}/static`,
    visibility: `${content}/visibility`,
  }
  return (
    <Tabs
      current={href[current]}
      label="상태 페이지 편집"
      tabs={[
        { href: href.content, label: '내용' },
        { href: href.notices, label: '장애 공지' },
        { href: href.visibility, label: '공개 설정' },
        { href: href.static, label: '정적 내보내기' },
      ]}
    />
  )
}
