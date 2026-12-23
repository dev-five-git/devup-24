'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { usePathname } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'

import { chooseCustomer } from '@/actions/customers'
import { Icon } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { NoMatch } from '@/components/common/NoMatch'
import { SearchField } from '@/components/common/SearchField'
import { type Customer, findCustomers } from '@/lib/customer'
import { leaveFor } from '@/lib/leave-for'

import { CustomerOption } from './CustomerOption'
import { CustomerState } from './CustomerState'

/** 고객이 8곳을 넘으면 맨 위에 찾기 칸을 둡니다 (명세 30:18821). */
const SEARCH_OVER = 8

/**
 * 고객 바꾸기 (03-5 31:44039): each customer with its monitors and 지금 상태, 전체 보기 and
 * [고객 관리]. Only the customers scroll. A lone customer has no 전체 보기: it is the same list.
 */
export function CustomerOptions({
  customers,
  current,
  onDone,
  steady = false,
}: {
  customers: Customer[]
  /** null: 전체 보기. */
  current: Customer | null
  /** Closes what holds the list. */
  onDone: () => void
  /** The list stays as high while looking: in a sheet, held at the bottom, the box would go down. */
  steady?: boolean
}) {
  const pathname = usePathname()
  const [words, setWords] = useState('')
  const [height, setHeight] = useState<number>()
  const list = useRef<HTMLUListElement>(null)
  const [, start] = useTransition()
  const shown = findCustomers(customers, words)
  function search(next: string) {
    if (steady && !words) setHeight(list.current?.offsetHeight)
    setWords(next)
  }
  function pick(id: number | null) {
    onDone()
    if (id !== (current?.id ?? null))
      start(async () => leaveFor(await chooseCustomer(id, pathname)))
  }
  return (
    <VStack maxH="100%" minH="0">
      {customers.length > SEARCH_OVER && (
        <Box flexShrink="0" pb="8px">
          <SearchField
            clearLabel="찾는 이름 지우기"
            label="고객 이름으로 찾기"
            onSearch={search}
            words={words}
          />
        </Box>
      )}
      <VStack
        ref={list}
        aria-label="고객"
        as="ul"
        flex="0 1 auto"
        listStyle="none"
        m="0"
        minH="0"
        overflowY="auto"
        p="0"
        style={height ? { flexBasis: height } : undefined}
      >
        {customers.length > 0 && shown.length === 0 && (
          <li>
            <NoMatch
              hint="이름을 다시 확인해 주세요."
              what="고객"
              words={words}
            />
          </li>
        )}
        {shown.map((c) => (
          <li key={c.id}>
            <CustomerOption
              badge={c.monitorCount > 0 && <CustomerState down={c.downCount} />}
              current={c.id === current?.id}
              icon="buildings"
              note={`감시 ${c.monitorCount}개`}
              onPick={() => pick(c.id)}
              title={c.name}
            />
          </li>
        ))}
      </VStack>
      <Box bg="$borderDefault" flexShrink="0" h="1px" />
      {customers.length > 1 && (
        <CustomerOption
          current={current === null}
          icon="squares-four"
          note={`모든 고객 · 감시 ${customers.reduce((n, c) => n + c.monitorCount, 0)}개`}
          onPick={() => pick(null)}
          title="전체 보기"
        />
      )}
      <Flex
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$subtle' }}
        alignItems="center"
        as={Link}
        borderRadius="8px"
        flexShrink="0"
        gap="4px"
        h={['44px', null, '40px']}
        props={{ href: '/customers', onClick: onDone }}
        px="12px"
        textDecoration="none"
      >
        <Text color="$link" typography="devup24Body14SemiBold">
          고객 관리
        </Text>
        <Icon bg="$link" name="caret-right" size="16px" />
      </Flex>
    </VStack>
  )
}
