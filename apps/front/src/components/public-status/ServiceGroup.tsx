import { Flex, Text, VStack } from '@devup-ui/react'

import type { PublicService } from '@/lib/public-status'

import { ServiceRow } from './ServiceRow'

/** A 묶음 of services (4:2825 웹 서비스 · 외부 연동 · 사내 시스템); a nameless one has no head. */
export function ServiceGroup({
  name,
  services,
  timeZone,
  copy,
}: {
  name: string | null
  services: PublicService[]
  timeZone: string
  copy?: boolean
}) {
  return (
    <VStack
      aria-label={name ?? undefined}
      as="section"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="16px"
      overflow="hidden"
    >
      {name && (
        <Flex
          alignItems="center"
          px={['16px', null, '24px']}
          py={['14px', null, '16px']}
        >
          <Text
            as="h2"
            color="$sub"
            m="0"
            overflowWrap="break-word"
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {name}
          </Text>
        </Flex>
      )}
      {/* The first row of a nameless group has no line above it. */}
      <VStack mt={name ? '0' : '-1px'}>
        {services.map((s) => (
          <ServiceRow
            key={s.name}
            copy={copy}
            service={s}
            timeZone={timeZone}
          />
        ))}
      </VStack>
    </VStack>
  )
}
