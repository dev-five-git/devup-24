'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useEffect, useRef, useState } from 'react'

import { Icon } from '@/components/common/Icon'
import { Notice } from '@/components/common/Notice'
import { TextLink } from '@/components/common/TextLink'
import { SecretsWindow } from '@/components/pages/home/SecretsWindow'
import { type ImportedFile, type Named, sumLine } from '@/lib/config-file'
import {
  emptyOf,
  emptyTitle,
  type SecretsWarning,
  waitingLine,
} from '@/lib/lost'

const SHOWN = 3

/** What is left to do with some of them: three names, and the others behind [외 N개 보기]. */
function ToDo({
  says,
  items,
  hrefOf,
}: {
  says: string
  items: Named[]
  hrefOf: (id: number) => string
}) {
  const [all, setAll] = useState(false)
  const more = items.length - SHOWN
  return (
    <VStack gap="2px">
      <Text color="$textDefault" typography="devup24Body14Regular">
        {`${says} ${items.length}개`}
      </Text>
      <Flex alignItems="center" columnGap="16px" flexWrap="wrap" m="0 -2px">
        {(all ? items : items.slice(0, SHOWN)).map((item) => (
          <TextLink key={item.id} href={hrefOf(item.id)}>
            {item.name}
          </TextLink>
        ))}
        {more > 0 && !all && (
          <TextLink
            aria-label={`${says} 외 ${more}개 보기`}
            onClick={() => setAll(true)}
          >
            {`외 ${more}개 보기`}
          </TextLink>
        )}
      </Flex>
    </VStack>
  )
}

/**
 * 반영한 뒤 (13-5-8 84:35101): what was done, which secrets it waits for, and what else has to be put in
 * by hand. The orange box follows what is still empty now.
 */
export function ImportResult({
  fresh,
  result,
  secrets,
}: {
  /** Just now, in place of the button that was pressed; not when it is looked at again. */
  fresh: boolean
  result: ImportedFile
  secrets: SecretsWarning | null
}) {
  const box = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    if (fresh) box.current?.focus()
  }, [fresh])
  const left = emptyOf(secrets, result.customerName)
  return (
    <VStack gap="20px">
      <Flex
        ref={box}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        as="output"
        bg="$statusUpBg"
        border="solid 1px $statusUpFg"
        borderRadius="8px"
        gap="10px"
        px="16px"
        py="12px"
        tabIndex={-1}
      >
        <Icon bg="$statusUpFg" name="check-circle-fill" size="20px" />
        <VStack flex="1" gap="2px" minW="0">
          <Text
            color="$statusUpFg"
            overflowWrap="anywhere"
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {result.createdCustomer
              ? `‘${result.customerName}’ 고객을 만들고 설정을 반영했습니다`
              : '설정을 반영했습니다'}
          </Text>
          <Text color="$textDefault" typography="devup24Body14Regular">
            {sumLine(result.totals)}
          </Text>
        </VStack>
      </Flex>
      {left && (
        <Notice
          action={<SecretsWindow warning={left} />}
          title={emptyTitle(left)}
          tone="warning"
        >
          {waitingLine(left)}
        </Notice>
      )}
      {result.heartbeats.length + result.logos.length > 0 && (
        <VStack bg="$subtle" borderRadius="8px" gap="12px" px="16px" py="12px">
          {result.heartbeats.length > 0 && (
            <ToDo
              hrefOf={(id) => `/monitors/${id}`}
              items={result.heartbeats}
              says="새 신호 주소를 넣을 배치 작업"
            />
          )}
          {result.logos.length > 0 && (
            <ToDo
              hrefOf={(id) => `/status-pages/${id}`}
              items={result.logos}
              says="로고를 다시 올릴 상태 페이지"
            />
          )}
        </VStack>
      )}
    </VStack>
  )
}
