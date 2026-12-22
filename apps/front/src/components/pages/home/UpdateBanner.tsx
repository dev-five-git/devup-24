import { Flex, VStack } from '@devup-ui/react'

import { dismissUpdate } from '@/actions/update'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { IconButton } from '@/components/common/IconButton'
import { versionSubject } from '@/lib/particle'

/** 업데이트 방법: the update section of the install guide (starts with backing up). */
export const UPDATE_DOC = 'https://github.com/dev-five-git/devup-24#업데이트'

export interface UpdateInfo {
  current: string
  show: boolean
  latest: { version: string; security: boolean; notesUrl: string } | null
}

/**
 * 새 버전 안내 (SCR-03-10, Figma 11:7173): last of the banners on every admin screen.
 * ✕ is 이 버전 다시 안 보기; a security release comes back at the next login (the API decides).
 */
export function UpdateBanner({ update }: { update: UpdateInfo }) {
  const latest = update.latest
  if (!update.show || !latest) return null
  return (
    <Banner
      action={
        <Flex gap="8px">
          <VStack flex={['1', null, 'initial']}>
            <Button
              external
              href={latest.notesUrl}
              icon="arrow-up-right"
              size="sm"
              touch
              variant="ghost"
            >
              바뀐 점 보기
            </Button>
          </VStack>
          <VStack flex={['1', null, 'initial']}>
            <Button
              external
              href={UPDATE_DOC}
              icon="arrow-up-right"
              size="sm"
              touch
              variant="secondary"
            >
              업데이트 방법
            </Button>
          </VStack>
        </Flex>
      }
      close={
        <form action={dismissUpdate}>
          <input name="version" type="hidden" value={latest.version} />
          <IconButton
            icon="x"
            iconColor="$sub"
            label="이 버전 다시 안 보기"
            size="sm"
            type="submit"
          />
        </form>
      }
      icon="warning-fill"
      title={
        latest.security
          ? `보안 수정이 들어간 새 버전 ${versionSubject(latest.version)} 나왔습니다`
          : `새 버전 ${versionSubject(latest.version)} 나왔습니다`
      }
      tone="warning"
    >
      {`지금 쓰는 버전은 v${update.current}입니다. 업데이트하기 전에 백업해 주세요.`}
    </Banner>
  )
}
