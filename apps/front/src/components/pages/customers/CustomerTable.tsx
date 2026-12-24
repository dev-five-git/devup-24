'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useId } from 'react'

import { ActionSheet } from '@/components/common/ActionSheet'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { ListCard } from '@/components/common/ListCard'
import { OffButton } from '@/components/common/OffButton'
import { type RowAction, RowMenu } from '@/components/common/RowMenu'
import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import type { Customer } from '@/lib/customer'

import { useCustomerActions } from './actions'

const COLUMNS = ['고객 이름', '감시 대상', '지금 장애', '상태 페이지', '시간대']

/** Why the last customer's [삭제] is greyed out (명세 31:43247). */
export const LAST_CUSTOMER = '고객이 하나뿐이라 지울 수 없습니다.'

/**
 * 고객 표 (SCR-11 31:42058): what each customer has, 지금 장애 in red when there is one, and
 * 열기 · 수정 · 삭제. One ⋯ under 1280, a card each under 768 (폭별 전환 명세 32:26393).
 */
export function CustomerTable({
  customers,
  installZone,
}: {
  customers: Customer[]
  /** Shown for a customer without its own. */
  installZone: string
}) {
  const { edit, remove, visit } = useCustomerActions()
  const last = customers.length === 1
  const reason = useId()
  const actions = (c: Customer): RowAction[] => [
    { icon: 'caret-right', label: '열기', onSelect: () => visit(c) },
    { icon: 'pencil-simple', label: '수정', onSelect: () => edit(c) },
    {
      danger: true,
      icon: 'trash',
      label: '삭제',
      onSelect: () => remove(c),
      why: last ? reason : undefined,
    },
  ]
  const down = (c: Customer) => (
    <Text
      as="span"
      color={c.downCount > 0 ? '$statusDownFg' : '$textDefault'}
      typography={
        c.downCount > 0 ? 'devup24Body14SemiBold' : 'devup24Body14Regular'
      }
    >
      {`${c.downCount}건`}
    </Text>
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
            minW={['700px', null, null, null, '960px']}
            tableLayout="fixed"
            w="100%"
          >
            <VisuallyHidden as="caption">고객</VisuallyHidden>
            <Box as="thead" bg="$subtle">
              <Box as="tr" h="36px">
                {/* Under 1280 narrower, so that every column is in view from 768. */}
                {COLUMNS.map((label, i) => (
                  <Box
                    key={label}
                    as="th"
                    p="0"
                    pl={i === 0 ? '24px' : '12px'}
                    scope="col"
                    textAlign="left"
                    w={
                      i === 0
                        ? undefined
                        : i === 4
                          ? ['148px', null, null, null, '172px']
                          : ['96px', null, null, null, '112px']
                    }
                  >
                    <Text
                      color="$sub"
                      typography="devup24Caption12SemiBold"
                      whiteSpace="pre"
                    >
                      {label}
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
                  w={['68px', null, null, null, '296px']}
                >
                  <VisuallyHidden>할 일</VisuallyHidden>
                </Box>
              </Box>
            </Box>
            <Box as="tbody">
              {customers.map((c) => (
                <Box
                  key={c.id}
                  as="tr"
                  borderTop="solid 1px $borderDefault"
                  h="48px"
                >
                  <Box as="td" p="0" pl="24px">
                    <Flex alignItems="center" gap="6px" minW="0">
                      <Icon bg="$sub" name="buildings" size="16px" />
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
                    </Flex>
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Regular"
                    >
                      {`${c.monitorCount}개`}
                    </Text>
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    {down(c)}
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Regular"
                    >
                      {`${c.statusPageCount}개`}
                    </Text>
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    <Text
                      color="$textDefault"
                      display="block"
                      overflow="hidden"
                      textOverflow="ellipsis"
                      title={c.timezone ?? installZone}
                      typography="devup24Body14Regular"
                      whiteSpace="nowrap"
                    >
                      {c.timezone ?? installZone}
                    </Text>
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
                      <RowMenu actions={actions(c)} label={c.name} />
                    </Flex>
                    <Flex
                      display={['none', null, null, null, 'flex']}
                      gap="4px"
                    >
                      {actions(c).map((a) =>
                        a.why ? (
                          <OffButton
                            key={a.label}
                            icon={a.icon}
                            label={`${c.name} ${a.label}`}
                            why={a.why}
                          >
                            {a.label}
                          </OffButton>
                        ) : (
                          <Button
                            key={a.label}
                            aria-label={`${c.name} ${a.label}`}
                            icon={a.icon}
                            onClick={a.onSelect}
                            size="sm"
                            variant="ghost"
                          >
                            {a.label}
                          </Button>
                        ),
                      )}
                    </Flex>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </TableScroll>
      </Box>
      <VStack
        aria-label="고객"
        as="ul"
        display={['flex', null, 'none']}
        gap="8px"
        listStyle="none"
        m="0"
        p="0"
      >
        {customers.map((c) => (
          <Box key={c.id} as="li">
            <ListCard
              facts={[
                ['감시 대상', `${c.monitorCount}개`],
                [
                  '지금 장애',
                  <Box
                    key="down"
                    as="span"
                    color={c.downCount > 0 ? '$statusDownFg' : '$title'}
                  >
                    {`${c.downCount}건`}
                  </Box>,
                ],
                ['상태 페이지', `${c.statusPageCount}개`],
              ]}
              menu={<ActionSheet actions={actions(c)} label={c.name} />}
              sub={c.timezone ?? installZone}
              title={c.name}
            />
          </Box>
        ))}
      </VStack>
      {last && (
        <Text color="$sub" id={reason} typography="devup24Caption12Regular">
          {LAST_CUSTOMER}
        </Text>
      )}
    </>
  )
}
