'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

import { TextLink } from '@/components/common/TextLink'
import type { PlanRow } from '@/lib/config-file'

const SHOWN = 3

/** The small lines of a row: three, and the others behind [외 N개 보기]. */
function Notes({ label, notes }: { label: string; notes: string[] }) {
  const [all, setAll] = useState(false)
  const more = notes.length - SHOWN
  return (
    <>
      {(all ? notes : notes.slice(0, SHOWN)).map((note) => (
        <Text
          key={note}
          color="$sub"
          overflowWrap="anywhere"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {note}
        </Text>
      ))}
      {more > 0 && !all && (
        <Box m="-4px -2px">
          <TextLink
            aria-label={`${label} 외 ${more}개 보기`}
            onClick={() => setAll(true)}
            size="touch"
          >
            {`외 ${more}개 보기`}
          </TextLink>
        </Box>
      )}
    </>
  )
}

/** 반영 전 확인 (13-5-2, 13-5-5): what would be added, changed and left alone, kind by kind. */
export function PlanTable({ rows }: { rows: PlanRow[] }) {
  return (
    <VStack aria-labelledby="config-plan-title" as="section">
      <Text
        as="h4"
        color="$title"
        id="config-plan-title"
        m="0"
        pb="8px"
        typography="devup24Body14SemiBold"
      >
        반영 전 확인
      </Text>
      <Box as="dl" m="0">
        {rows.map((row) => (
          <Flex
            key={row.key}
            borderTop="solid 1px $borderDefault"
            gap={['12px', null, '16px']}
            py="12px"
          >
            <Text
              as="dt"
              color="$sub"
              flexShrink="0"
              typography="devup24Body14Regular"
              w={['72px', null, '160px']}
            >
              {row.label}
            </Text>
            <VStack as="dd" flex="1" gap="4px" m="0" minW="0">
              <Text color="$title" typography="devup24Body14Medium">
                {row.counts.map((count, i) => (
                  <Box key={count} as="span">
                    {i > 0 && ' · '}
                    <Box as="span" whiteSpace="nowrap">
                      {count}
                    </Box>
                  </Box>
                ))}
              </Text>
              <Notes label={row.label} notes={row.notes} />
            </VStack>
          </Flex>
        ))}
      </Box>
    </VStack>
  )
}
