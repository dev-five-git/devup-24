import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'

/**
 * Over 내용 and 장애 공지 of a page that is not published (08-8-4 100:42940, 08-8-4-2 100:43010), and
 * over a new 공지 and one of them, which the lists open past that tab (08-8-6 113:45900). It has no
 * ✕: it goes once the page is published.
 */
export function UnpublishedBanner({
  id,
  tab,
}: {
  id: number
  tab: 'content' | 'notices'
}) {
  return (
    <Banner
      action={
        <Button
          href={`/status-pages/${id}/visibility?focus=publish`}
          size="sm"
          stacked
          variant="secondary"
        >
          공개 설정 열기
        </Button>
      }
      icon="eye-slash"
      title="게시하지 않은 상태 페이지입니다"
      tone="neutral"
    >
      {tab === 'content'
        ? '이용자가 열면 ‘없는 주소’가 나옵니다. 아래 미리보기로 확인하고 ‘공개 설정’에서 게시해 주세요.'
        : '공지를 올려도 이용자가 볼 수 없습니다. 먼저 ‘공개 설정’에서 게시해 주세요.'}
    </Banner>
  )
}
