import { Banner } from '@/components/common/Banner'
import { secretsLine, type SecretsWarning } from '@/lib/lost'

import { SecretsWindow } from './SecretsWindow'

/**
 * 저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다 (SCR-03-D3 55:50684): of every customer, whoever is
 * chosen, since their alerts are cut off too. No ✕: it goes when all are typed again.
 */
export function SecretsBanner({ warning }: { warning: SecretsWarning }) {
  return (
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
