import { Box, Flex, Text } from '@devup-ui/react'

import { NeedMark } from './NeedMark'

export interface DocRow {
  name: string
  form?: string
  means: string
  needed?: boolean
}

/**
 * A table of the API 문서 (14-3 99:26280, 14-3-4 101:43336): 이름 · 형식 · 설명, 응답 코드 · code ·
 * 뜻, or two columns without the middle one. Under 768 each row is a stack and the head is gone.
 */
export function DocTable({
  label,
  head,
  parts,
  code = false,
}: {
  /** What the table is, to a screen reader. */
  label: string
  head: [string, string, string] | [string, string]
  parts: { title?: string; note?: string; rows: DocRow[] }[]
  /** The names are names of values, in the letters of code. */
  code?: boolean
}) {
  const wide = head.length === 3
  return (
    <Box border="solid 1px $borderDefault" borderRadius="8px" overflow="hidden">
      <Box
        aria-label={label}
        as="table"
        borderCollapse="collapse"
        display={['block', null, 'table']}
        tableLayout="fixed"
        w="100%"
      >
        <Box
          as="thead"
          bg="$subtle"
          display={['none', null, 'table-header-group']}
        >
          <Box as="tr">
            {head.map((h, i) => (
              <Box
                key={h}
                as="th"
                h="36px"
                p="0"
                pl="16px"
                pr={i === head.length - 1 ? '16px' : '0'}
                scope="col"
                textAlign="left"
                w={i === 0 ? '224px' : i === 1 && wide ? '216px' : undefined}
              >
                <Text color="$sub" typography="devup24Caption12SemiBold">
                  {h}
                </Text>
              </Box>
            ))}
          </Box>
        </Box>
        {parts.map((part, p) => (
          <Box
            key={part.title ?? p}
            as="tbody"
            display={['block', null, 'table-row-group']}
          >
            {part.title && (
              <Box
                as="tr"
                bg="$subtle"
                borderTop={
                  p === 0
                    ? ['none', null, 'solid 1px $borderDefault']
                    : 'solid 1px $borderDefault'
                }
                display={['block', null, 'table-row']}
              >
                <Box
                  as="th"
                  colSpan={head.length}
                  display={['block', null, 'table-cell']}
                  px="16px"
                  py="10px"
                  scope="rowgroup"
                  textAlign="left"
                >
                  <Text color="$title" typography="devup24Caption12SemiBold">
                    {part.title}
                  </Text>
                  {part.note && (
                    <Text
                      color="$sub"
                      display="block"
                      pt="2px"
                      typography="devup24Caption12Regular"
                      wordBreak="keep-all"
                    >
                      {part.note}
                    </Text>
                  )}
                </Box>
              </Box>
            )}
            {part.rows.map((row, r) => (
              <Box
                key={row.name}
                as="tr"
                borderTop={
                  p === 0 && r === 0 && !part.title
                    ? ['none', null, 'solid 1px $borderDefault']
                    : 'solid 1px $borderDefault'
                }
                display={['flex', null, 'table-row']}
                flexDirection="column"
                gap="4px"
                px={['16px', null, '0']}
                py={['12px', null, '0']}
              >
                <Box
                  as="th"
                  p="0"
                  pl={['0', null, '16px']}
                  py={['0', null, '10px']}
                  scope="row"
                  textAlign="left"
                  verticalAlign="top"
                >
                  <Flex alignItems="center" gap="6px" minH="20px">
                    {code ? (
                      <Text
                        as="code"
                        color="$title"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fontSize="12px"
                        fontVariantLigatures="none"
                        fontWeight="400"
                        lineHeight="18px"
                        minW="0"
                        overflowWrap="anywhere"
                      >
                        {row.name}
                      </Text>
                    ) : (
                      <Text color="$title" typography="devup24Body14SemiBold">
                        {row.name}
                      </Text>
                    )}
                    {row.needed && <NeedMark />}
                  </Flex>
                </Box>
                {wide && (
                  <Box
                    as="td"
                    p="0"
                    pl={['0', null, '16px']}
                    py={['0', null, '10px']}
                    verticalAlign="top"
                  >
                    <Text
                      color="$sub"
                      display="block"
                      overflowWrap="anywhere"
                      typography="devup24Body14Regular"
                      wordBreak="keep-all"
                    >
                      {row.form}
                    </Text>
                  </Box>
                )}
                <Box
                  as="td"
                  p="0"
                  px={['0', null, '16px']}
                  py={['0', null, '10px']}
                  verticalAlign="top"
                >
                  <Text
                    color="$textDefault"
                    display="block"
                    overflowWrap="anywhere"
                    textWrap="pretty"
                    typography="devup24Body14Regular"
                    wordBreak="keep-all"
                  >
                    {/* [] stays with the word after it: "[]를". */}
                    {row.means.replaceAll('[]', '[]\u2060')}
                  </Text>
                </Box>
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
