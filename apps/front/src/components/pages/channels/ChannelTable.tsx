'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { ActionSheet } from '@/components/common/ActionSheet'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { ListCard } from '@/components/common/ListCard'
import { RowMenu } from '@/components/common/RowMenu'
import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { Owner } from '@/components/customers/Owner'
import {
  type Channel,
  CHANNEL_ICON,
  CHANNEL_LABEL,
  lastSent,
  sendsWell,
} from '@/lib/channels'
import { type Customer, nameOf } from '@/lib/customer'

import { useChannelActions } from './actions'

const COLUMNS: { label: string; w?: string }[] = [
  { label: '이름' },
  { label: '종류', w: '88px' },
  { label: '기본', w: '60px' },
  { label: '연결된 감시', w: '84px' },
  // '보낼 수 없음 · 메일 비밀번호를 읽지 못함' and room before [시험].
  { label: '최근 발송', w: '284px' },
]

/** In place of 최근 발송 while a test is on its way: up to 20 seconds (명세 11:17354). */
const SENDING = '시험 보내는 중…'

/**
 * 알림 채널 목록 (SCR-07 11:14802): kind, 기본, how many monitors use it (opens the list), the
 * last send — a failed one in red with why — and 시험 · 수정 · 삭제.
 */
export function ChannelTable({
  channels,
  customers,
  timezone,
  now,
}: {
  channels: Channel[]
  /** 전체 보기: whose each one is, under its name and on its card (07-2-4-M). */
  customers: Customer[] | null
  timezone: string
  now: Date
}) {
  const { add, edit, remove, showMonitors, test, testing } = useChannelActions()
  const empty = (
    <VStack alignItems="center" gap="16px" px="24px" py="56px">
      <Center bg="$subtle" borderRadius="28px" boxSize="56px">
        <Icon bg="$sub" name="bell" size="28px" />
      </Center>
      <VStack alignItems="center" gap="6px">
        <Text color="$title" typography="devup24Heading16SemiBold">
          아직 알림 채널이 없습니다
        </Text>
        <Text
          color="$sub"
          textAlign="center"
          textWrap="balance"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          장애가 나면 알림을 받을 Slack·잔디·이메일·웹훅을 더해 주세요.
        </Text>
      </VStack>
      <Button icon="plus" onClick={add}>
        알림 채널 추가
      </Button>
    </VStack>
  )
  const defaultBadge = (
    <Flex
      alignItems="center"
      bg="$primarySubtle"
      borderRadius="12px"
      flexShrink="0"
      h="24px"
      px="10px"
      py="2px"
      w="fit-content"
    >
      <Text color="$primary" typography="devup24Caption12SemiBold">
        기본
      </Text>
    </Flex>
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
            minW={['812px', null, null, null, '968px']}
            tableLayout="fixed"
            w="100%"
          >
            <VisuallyHidden as="caption">알림 채널</VisuallyHidden>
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
                {/* 할 일: three buttons from 1280, one ⋯ (44) under it, kept on the right. */}
                <Box
                  as="th"
                  p="0"
                  pl="12px"
                  pr={['12px', null, null, null, '24px']}
                  scope="col"
                  w={['68px', null, null, null, '260px']}
                >
                  <VisuallyHidden>할 일</VisuallyHidden>
                </Box>
              </Box>
            </Box>
            <Box as="tbody">
              {channels.length === 0 && (
                <Box as="tr" borderTop="solid 1px $borderDefault">
                  <Box as="td" colSpan={COLUMNS.length + 1} p="0">
                    {empty}
                  </Box>
                </Box>
              )}
              {channels.map((c) => {
                const sent = lastSent(c, timezone, now)
                return (
                  <Box
                    key={c.id}
                    as="tr"
                    borderTop="solid 1px $borderDefault"
                    h="60px"
                  >
                    <Box as="td" p="0" pl="24px">
                      <Flex alignItems="center" gap="6px" minW="0">
                        <Center
                          bg="$subtle"
                          borderRadius="8px"
                          boxSize="32px"
                          flexShrink="0"
                        >
                          <Icon
                            bg="$textDefault"
                            name={CHANNEL_ICON[c.kind]}
                            size="16px"
                          />
                        </Center>
                        <VStack flex="1" gap="2px" minW="0">
                          <Text
                            color="$title"
                            overflow="hidden"
                            textOverflow="ellipsis"
                            title={c.name}
                            typography="devup24Body14SemiBold"
                            whiteSpace="nowrap"
                          >
                            {c.name}
                          </Text>
                          {customers && (
                            <Owner name={nameOf(customers, c.customerId)} />
                          )}
                        </VStack>
                      </Flex>
                    </Box>
                    <Box as="td" p="0" pl="12px">
                      <Text
                        color="$textDefault"
                        typography="devup24Body14Regular"
                      >
                        {CHANNEL_LABEL[c.kind]}
                      </Text>
                    </Box>
                    <Box as="td" p="0" pl="12px">
                      {c.isDefault ? (
                        defaultBadge
                      ) : (
                        <Text color="$sub" typography="devup24Body14Regular">
                          -
                        </Text>
                      )}
                    </Box>
                    <Box as="td" p="0" pl="12px">
                      <Text
                        _focusVisible={{
                          outline: '2px solid $ring',
                          outlineOffset: '2px',
                        }}
                        _hover={{ textDecoration: 'underline' }}
                        aria-label={`${c.name} 채널로 알림을 받는 감시 대상 ${c.monitorCount}개 보기`}
                        as="button"
                        bg="transparent"
                        border="none"
                        borderRadius="4px"
                        color="$link"
                        cursor="pointer"
                        onClick={() => showMonitors(c)}
                        p="0"
                        textUnderlineOffset="4px"
                        type="button"
                        typography="devup24Body14Medium"
                      >
                        {`${c.monitorCount}개`}
                      </Text>
                    </Box>
                    <Box as="td" p="0" pl="12px">
                      {testing.has(c.id) ? (
                        <Text color="$sub" typography="devup24Body14Regular">
                          {SENDING}
                        </Text>
                      ) : sent ? (
                        <Flex alignItems="center" gap="6px" minW="0">
                          <Icon
                            bg={sendsWell(c) ? '$statusUpFg' : '$statusDownFg'}
                            name={
                              sendsWell(c)
                                ? 'check-circle-fill'
                                : 'x-circle-fill'
                            }
                            size="16px"
                          />
                          <Text
                            color={
                              sendsWell(c) ? '$textDefault' : '$statusDownFg'
                            }
                            overflow="hidden"
                            textOverflow="ellipsis"
                            title={sent}
                            typography="devup24Body14Regular"
                            whiteSpace="nowrap"
                          >
                            {sent}
                          </Text>
                        </Flex>
                      ) : (
                        <Text color="$sub" typography="devup24Body14Regular">
                          아직 보낸 적 없음
                        </Text>
                      )}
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
                        <RowMenu
                          actions={[
                            {
                              disabled: testing.has(c.id),
                              icon: 'play',
                              label: '시험',
                              onSelect: () => test(c),
                            },
                            {
                              icon: 'pencil-simple',
                              label: '수정',
                              onSelect: () => edit(c),
                            },
                            {
                              danger: true,
                              icon: 'trash',
                              label: '삭제',
                              onSelect: () => remove(c),
                            },
                          ]}
                          label={c.name}
                        />
                      </Flex>
                      <Flex
                        display={['none', null, null, null, 'flex']}
                        gap="6px"
                        justifyContent="flex-end"
                      >
                        <Button
                          aria-busy={testing.has(c.id)}
                          aria-label={`${c.name} 시험 보내기`}
                          disabled={testing.has(c.id)}
                          icon="play"
                          onClick={() => test(c)}
                          size="sm"
                          variant="secondary"
                        >
                          시험
                        </Button>
                        <Button
                          aria-label={`${c.name} 수정`}
                          icon="pencil-simple"
                          onClick={() => edit(c)}
                          size="sm"
                          variant="secondary"
                        >
                          수정
                        </Button>
                        <Button
                          aria-label={`${c.name} 삭제`}
                          icon="trash"
                          onClick={() => remove(c)}
                          size="sm"
                          variant="ghost"
                        >
                          삭제
                        </Button>
                      </Flex>
                    </Box>
                  </Box>
                )
              })}
            </Box>
          </Box>
        </TableScroll>
      </Box>
      {/* 768 미만 (명세 32:26393): a card a channel, 시험 · 수정 · 삭제 behind ⋯ in a sheet. */}
      {channels.length === 0 ? (
        <Box
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="12px"
          display={['block', null, 'none']}
        >
          {empty}
        </Box>
      ) : (
        <VStack
          aria-label="알림 채널"
          as="ul"
          display={['flex', null, 'none']}
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
        >
          {channels.map((c) => {
            const sent = lastSent(c, timezone, now)
            // A failed last send in red, as in the table.
            const lastSend = sent ? (
              <Box as="span" color={sendsWell(c) ? '$title' : '$statusDownFg'}>
                {sent}
              </Box>
            ) : (
              '아직 보낸 적 없음'
            )
            return (
              <Box key={c.id} as="li">
                <ListCard
                  badge={c.isDefault && defaultBadge}
                  facts={[
                    ['연결된 감시', `${c.monitorCount}개`],
                    ['최근 발송', testing.has(c.id) ? SENDING : lastSend],
                  ]}
                  menu={
                    <ActionSheet
                      actions={[
                        {
                          disabled: testing.has(c.id),
                          icon: 'play',
                          label: '시험',
                          onSelect: () => test(c),
                        },
                        {
                          icon: 'pencil-simple',
                          label: '수정',
                          onSelect: () => edit(c),
                        },
                        {
                          danger: true,
                          icon: 'trash',
                          label: '삭제',
                          onSelect: () => remove(c),
                        },
                      ]}
                      label={c.name}
                    />
                  }
                  sub={[
                    CHANNEL_LABEL[c.kind],
                    ...(customers ? [nameOf(customers, c.customerId)] : []),
                  ].join(' · ')}
                  title={c.name}
                />
              </Box>
            )
          })}
        </VStack>
      )}
    </>
  )
}
