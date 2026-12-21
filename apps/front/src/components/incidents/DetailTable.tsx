import { Box, Flex, Text } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'

export interface DetailColumn {
  label: string
  w?: string
}

/**
 * A card with a heading and a table (SCR-06-2 확인 기록, 보낸 알림): 36px head row, 44px rows,
 * 24px sides. `children` are the rows; `empty` replaces the table body.
 */
export function DetailTable({
  title,
  columns,
  children,
  empty,
}: {
  title: string
  columns: DetailColumn[]
  children?: ReactNode
  empty?: ReactNode
}) {
  return (
    <Box
      as="section"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
    >
      <Flex alignItems="center" px="24px" py="16px">
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          {title}
        </Text>
      </Flex>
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
          <Box as="tbody">
            {empty ? (
              <Box as="tr" borderTop="solid 1px $borderDefault">
                <Box as="td" colSpan={columns.length} p="0">
                  {empty}
                </Box>
              </Box>
            ) : (
              children
            )}
          </Box>
        </Box>
      </TableScroll>
    </Box>
  )
}
