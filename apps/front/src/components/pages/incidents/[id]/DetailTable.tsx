import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'

export interface DetailColumn {
  label: string
  w?: string
}

/**
 * A card with a heading and a table (SCR-06-2 확인 기록, 보낸 알림): 36px head row, 44px rows,
 * 24px sides. `children` are the rows; `empty` replaces the table body. Under 768 (폭별 전환
 * 명세 32:26393) the heading stands on the page and `cards` — the rows as ListCards — follow it.
 */
export function DetailTable({
  title,
  columns,
  children,
  cards,
  empty,
}: {
  title: string
  columns: DetailColumn[]
  children?: ReactNode
  cards?: ReactNode
  empty?: ReactNode
}) {
  return (
    <Box
      as="section"
      bg={['transparent', null, '$surface']}
      border={['none', null, 'solid 1px $borderDefault']}
      borderRadius="12px"
      overflow="hidden"
    >
      <Flex
        alignItems="center"
        pb={['12px', null, '16px']}
        pt={['0', null, '16px']}
        px={['0', null, '24px']}
      >
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          {title}
        </Text>
      </Flex>
      <Box display={['none', null, 'block']}>
        <TableScroll>
          <Box
            as="table"
            borderCollapse="collapse"
            minW="640px"
            tableLayout="fixed"
            w="100%"
          >
            <VisuallyHidden as="caption">{title}</VisuallyHidden>
            <Box as="thead" bg="$subtle">
              <Box as="tr" h="36px">
                {columns.map((c, i) => (
                  <Box
                    key={c.label}
                    as="th"
                    p="0"
                    pl={i === 0 ? '24px' : '12px'}
                    pr={i === columns.length - 1 ? '24px' : '0'}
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
              </Box>
            </Box>
            <Box as="tbody">{!empty && children}</Box>
          </Box>
        </TableScroll>
      </Box>
      {empty ? (
        <Box
          bg="$surface"
          border={['solid 1px $borderDefault', null, 'none']}
          borderRadius={['12px', null, '0']}
          borderTop="solid 1px $borderDefault"
        >
          {empty}
        </Box>
      ) : (
        <VStack
          aria-label={title}
          as="ul"
          display={['flex', null, 'none']}
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
        >
          {cards}
        </VStack>
      )}
    </Box>
  )
}
