import { PublicMessage } from './PublicMessage'

/** 없는 주소 (09-6-2 11:22843). */
export function PublicNotFound() {
  return (
    <PublicMessage
      icon="magnifying-glass"
      text="주소를 다시 확인해 주세요."
      title="상태 페이지를 찾을 수 없습니다"
    />
  )
}
