'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Checkbox } from '@/components/common/Checkbox'
import type { PageService } from '@/lib/notices'

/** 영향받는 서비스 (08-4 11:20143): the page's services to tick; also in [제목·영향 고치기]. */
export function AffectedServices({
  services,
  value,
  onChange,
}: {
  services: PageService[]
  value: number[]
  onChange: (affected: number[]) => void
}) {
  return (
    <VStack as="fieldset" border="none" gap="4px" m="0" p="0">
      <Text as="legend" color="$title" p="0" typography="devup24Body14SemiBold">
        영향받는 서비스
      </Text>
      {services.length === 0 && (
        <Text color="$sub" py="8px" typography="devup24Body14Regular">
          이 상태 페이지에 보여 줄 서비스가 아직 없습니다.
        </Text>
      )}
      {services.map((s) => (
        <Flex key={s.monitorId} alignItems="center" minH="40px">
          <Checkbox
            checked={value.includes(s.monitorId)}
            label={s.name}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [...value, s.monitorId]
                  : value.filter((x) => x !== s.monitorId),
              )
            }
          />
        </Flex>
      ))}
    </VStack>
  )
}
