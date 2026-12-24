'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { ActionSheet } from '@/components/common/ActionSheet'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { ListCard } from '@/components/common/ListCard'
import { type RowAction, RowMenu } from '@/components/common/RowMenu'
import { TableScroll } from '@/components/common/TableScroll'
import { TextLink } from '@/components/common/TextLink'
import { ToneBadge } from '@/components/common/ToneBadge'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { Owner } from '@/components/customers/Owner'
import { type ApiKey, keyState, lastUsed, ROLE } from '@/lib/api-keys'
import { type Customer, nameOf } from '@/lib/customer'

import { useKeyActions } from './actions'

const COLUMNS: { label: string; w?: string }[] = [
  { label: '이름' },
  { label: '상태', w: '122px' },
  { label: '만료일', w: '122px' },
  { label: '앞 8자리', w: '122px' },
  { label: '역할', w: '102px' },
  { label: '마지막 사용', w: '122px' },
]

/** A cell of plain words. */
function words(children: ReactNode) {
  return (
    <Text
      color="$textDefault"
      typography="devup24Body14Regular"
      whiteSpace="nowrap"
    >
      {children}
    </Text>
  )
}

/**
 * API 키 목록 (SCR-12 31:39150, 12-M 79:30062, 12-5 31:40247), 상태 right after the name so that it is
 * seen where the table scrolls (검수 12/23 00:24). What can be done follows the state:
 * [끄기]; [켜기] [삭제]; expired only [삭제]. One ⋯ under 1280, a card each under 768.
 */
export function KeyTable({
  keys,
  customers,
  timezone,
  now,
}: {
  keys: ApiKey[]
  /** 전체 보기: whose each key is, under its name. */
  customers: Customer[] | null
  timezone: string
  now: Date
}) {
  const { issue, remove, turn } = useKeyActions()
  const ownerOf = (k: ApiKey) =>
    customers ? nameOf(customers, k.customerId) : undefined
  const badge = (k: ApiKey) => {
    const { label, tone } = keyState(k)
    return <ToneBadge tone={tone}>{label}</ToneBadge>
  }
  function actions(k: ApiKey): RowAction[] {
    const off: RowAction = {
      icon: 'pause',
      label: '끄기',
      onSelect: () => turn(k, false),
    }
    const on: RowAction = {
      icon: 'play',
      label: '켜기',
      onSelect: () => turn(k, true),
    }
    const away: RowAction = {
      danger: true,
      icon: 'trash',
      label: '삭제',
      onSelect: () => remove(k),
    }
    return { expired: [away], off: [on, away], on: [off] }[k.state]
  }
  if (keys.length === 0)
    return (
      <Box bg="$surface" border="solid 1px $borderDefault" borderRadius="12px">
        <VStack
          alignItems="center"
          gap="16px"
          px={['16px', '24px']}
          py={['40px', '56px']}
        >
          <Center bg="$subtle" borderRadius="28px" boxSize="56px">
            <Icon bg="$sub" name="key" size="28px" />
          </Center>
          <VStack alignItems="center" gap="6px" textAlign="center">
            <Text color="$title" typography="devup24Heading16SemiBold">
              아직 발급한 API 키가 없습니다
            </Text>
            <Text
              color="$sub"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              배포 자동화나 다른 시스템에서 Devup24를 다룰 때 발급합니다.
            </Text>
          </VStack>
          {/* Under 600 the one over the list is as wide as the screen (12-5-2-M 99:27761). */}
          <Box display={['none', 'block']}>
            <Button icon="key" onClick={issue}>
              API 키 발급
            </Button>
          </Box>
          <TextLink href="/api-docs" icon="caret-right" size="touch">
            API 문서 보기
          </TextLink>
        </VStack>
      </Box>
    )
  return (
    <>
      <Box
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        display={['none', null, 'block']}
        overflow="hidden"
      >
        <TableScroll end>
          <Box
            as="table"
            borderCollapse="collapse"
            minW={['860px', null, null, null, '1000px']}
            tableLayout="fixed"
            w="100%"
          >
            <VisuallyHidden as="caption">API 키</VisuallyHidden>
            <Box as="thead" bg="$subtle">
              <Box as="tr" h="36px">
                {COLUMNS.map((c, i) => (
                  <Box
                    key={c.label}
                    as="th"
                    p="0"
                    pl={i === 0 ? '24px' : '12px'}
                    scope="col"
                    textAlign="left"
                    w={c.w}
                  >
                    <Text
                      color="$sub"
                      typography="devup24Caption12SemiBold"
                      whiteSpace="pre"
                    >
                      {c.label}
                    </Text>
                  </Box>
                ))}
                <Box
                  as="th"
                  p="0"
                  pl="12px"
                  pr={['12px', null, null, null, '24px']}
                  scope="col"
                  w={['68px', null, null, null, '186px']}
                >
                  <VisuallyHidden>할 일</VisuallyHidden>
                </Box>
              </Box>
            </Box>
            <Box as="tbody">
              {keys.map((k) => (
                <Box
                  key={k.id}
                  as="tr"
                  borderTop="solid 1px $borderDefault"
                  h={customers ? '56px' : '48px'}
                >
                  <Box as="td" p="0" pl="24px">
                    <Text
                      color="$title"
                      display="block"
                      overflow="hidden"
                      textOverflow="ellipsis"
                      title={k.name}
                      typography="devup24Body14SemiBold"
                      whiteSpace="nowrap"
                    >
                      {k.name}
                    </Text>
                    <Owner name={ownerOf(k)} />
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    {badge(k)}
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    {words(k.expiresOn ?? '만료 없음')}
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    <Text
                      as="code"
                      color="$textDefault"
                      fontVariantLigatures="none"
                      typography="devup24Body14Medium"
                    >
                      {k.startsWith}
                    </Text>
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    {words(ROLE[k.role])}
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    {words(lastUsed(k, timezone, now))}
                  </Box>
                  <Box
                    as="td"
                    p="0"
                    pl="12px"
                    pr={['12px', null, null, null, '24px']}
                  >
                    <Flex
                      display={['flex', null, null, null, 'none']}
                      justifyContent="flex-end"
                    >
                      <RowMenu actions={actions(k)} label={k.name} />
                    </Flex>
                    <Flex
                      display={['none', null, null, null, 'flex']}
                      gap="4px"
                    >
                      {actions(k).map((a) => (
                        <Button
                          key={a.label}
                          aria-label={`${k.name} ${a.label}`}
                          icon={a.icon}
                          onClick={a.onSelect}
                          size="sm"
                          variant="ghost"
                        >
                          {a.label}
                        </Button>
                      ))}
                    </Flex>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </TableScroll>
      </Box>
      <VStack
        aria-label="API 키"
        as="ul"
        display={['flex', null, 'none']}
        gap="8px"
        listStyle="none"
        m="0"
        p="0"
      >
        {keys.map((k) => (
          <Box key={k.id} as="li">
            <ListCard
              badge={badge(k)}
              facts={[
                ['만료일', k.expiresOn ?? '만료 없음'],
                ['마지막 사용', lastUsed(k, timezone, now)],
              ]}
              lastFactAlone
              menu={<ActionSheet actions={actions(k)} label={k.name} />}
              owner={ownerOf(k)}
              sub={`${k.startsWith} · ${ROLE[k.role]}`}
              title={k.name}
            />
          </Box>
        ))}
      </VStack>
    </>
  )
}
