import { Flex } from '@devup-ui/react'

import { FormCard } from '@/components/common/FormCard'
import { TextLink } from '@/components/common/TextLink'

/** The backup section of the install guide. */
export const BACKUP_DOC = 'https://github.com/dev-five-git/devup-24#백업과-복구'

/** 백업 (31:37931): how, by where the records are. */
export function BackupCard({ postgres }: { postgres: boolean }) {
  return (
    <FormCard
      description={
        postgres ? (
          <>
            pg_dump로 데이터베이스를 백업하고, 새 서버에서 되살립니다. 업데이트
            전에는 꼭 백업해 주세요.
            <br />
            데이터 폴더의 열쇠 파일(secret.key)도 함께 백업하세요. 없으면 저장한
            비밀번호·토큰·웹훅 주소를 되살릴 수 없습니다.
          </>
        ) : (
          <>
            서버를 멈추고 데이터 폴더를 복사해 백업합니다. 새 서버의 같은 위치에
            넣으면 되살아납니다. 업데이트 전에는 꼭 백업해 주세요.
            <br />
            열쇠 파일(secret.key)도 함께 백업하세요. 없으면 저장한
            비밀번호·토큰·웹훅 주소를 되살릴 수 없습니다.
          </>
        )
      }
      title="백업"
    >
      {/* The link is 44 high under 1024, 32 from there on. */}
      <Flex m={['-12px -2px', null, null, '-4px -2px']}>
        <TextLink external href={BACKUP_DOC} size="touch">
          백업·복구 방법 보기
        </TextLink>
      </Flex>
    </FormCard>
  )
}
