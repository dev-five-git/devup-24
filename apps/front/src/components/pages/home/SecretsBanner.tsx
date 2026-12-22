import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { onlyTwoFactor, secretsLine, type SecretsWarning } from '@/lib/lost'

import { SecretsWindow } from './SecretsWindow'

/**
 * 저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다 (SCR-03-D3 55:50684): of every customer, whoever is
 * chosen, since their alerts are cut off too. No ✕: it goes when all are typed again. With only
 * 2단계 인증 left it says to turn that off and on before logging out (03-D3-3).
 */
export function SecretsBanner({ warning }: { warning: SecretsWarning }) {
  return onlyTwoFactor(warning) ? (
    <Banner
      action={
        <Button href="/settings/security" size="sm" touch variant="secondary">
          보안 설정 열기
        </Button>
      }
      icon="warning-fill"
      title="2단계 인증 번호를 확인할 수 없습니다"
      tone="warning"
    >
      열쇠 파일(secret.key)이 바뀌었습니다. 로그아웃하면 복구 코드로만 들어올 수
      있으니 지금 껐다가 다시 켜 주세요.
    </Banner>
  ) : (
    <Banner
      action={<SecretsWindow warning={warning} />}
      icon="warning-fill"
      title="저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다"
      tone="warning"
    >
      {secretsLine(warning)}
    </Banner>
  )
}
