import { dismissAddressNotice } from '@/actions/settings'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { IconButton } from '@/components/common/IconButton'

/**
 * 외부 접속 주소가 비어 있습니다 (SCR-03-D2 48:45883): the last of the banners, under the amber
 * ones. ✕ closes it for good; it comes back once an address was saved and taken away.
 */
export function AddressNotice() {
  return (
    <Banner
      action={
        <Button href="/settings" size="sm" touch variant="secondary">
          설정으로 가기
        </Button>
      }
      close={
        <form action={dismissAddressNotice}>
          <IconButton
            icon="x"
            iconColor="$sub"
            label="외부 접속 주소 안내 닫기"
            size="sm"
            type="submit"
          />
        </form>
      }
      icon="info-fill"
      title="외부 접속 주소가 비어 있습니다"
      tone="info"
    >
      알림에 ‘상세 보기’ 링크가 들어가지 않습니다. 주소를 넣으면 메일·Slack·잔디
      알림에서 바로 열 수 있습니다.
    </Banner>
  )
}
