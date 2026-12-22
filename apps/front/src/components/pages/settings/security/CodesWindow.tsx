'use client'

import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/common/Checkbox'
import { Notice } from '@/components/common/Notice'
import { useCopy } from '@/components/common/useCopy'

/** Saves the codes as a file of this browser; nothing is asked of the server. */
function download(codes: string[], username: string) {
  const text = [
    'Devup24 복구 코드',
    `아이디: ${username}`,
    '코드 하나로 한 번만 로그인할 수 있습니다.',
    '',
    ...codes,
    '',
  ].join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  link.download = 'devup24-recovery-codes.txt'
  link.click()
  URL.revokeObjectURL(link.href)
}

/**
 * 복구 코드를 보관해 주세요 (SCR-13-3-2 31:35734): the ten codes, shown this once. [다 했습니다]
 * waits for the checkbox.
 */
export function CodesWindow({
  codes,
  username,
  kept,
  onKept,
  onDone,
}: {
  codes: string[]
  username: string
  /** 복구 코드를 안전한 곳에 보관했습니다. */
  kept: boolean
  onKept: (kept: boolean) => void
  onDone: () => void
}) {
  const { copy, shortcut, source, state } = useCopy<HTMLUListElement>(
    codes.join('\n'),
  )
  const copied = state === 'copied'
  return (
    <>
      <VStack gap="16px">
        <Notice title="이 코드는 지금 한 번만 보입니다" tone="warning">
          인증 앱을 쓸 수 없을 때 코드 하나로 로그인합니다. 쓴 코드는 다시 쓸 수
          없습니다.
        </Notice>
        <Flex
          ref={source}
          aria-label="복구 코드"
          as="ul"
          bg="$subtle"
          borderRadius="8px"
          flexWrap="wrap"
          gap="8px"
          listStyle="none"
          m="0"
          p="16px"
        >
          {codes.map((code) => (
            <Text
              key={code}
              as="li"
              bg="$surface"
              borderRadius="6px"
              color="$title"
              // Written down by hand: the font would draw the x of 2x3h as a multiplication sign,
              // and has that under more than one feature ("calt" 0 alone changes nothing).
              fontVariantLigatures="none"
              px="12px"
              py="6px"
              textAlign="center"
              typography="devup24Body14Medium"
              w={['calc(50% - 4px)', null, '120px']}
            >
              {code}
            </Text>
          ))}
        </Flex>
        <Flex gap="8px">
          <Button
            icon="download-simple"
            onClick={() => download(codes, username)}
            stacked
            variant="secondary"
          >
            내려받기
          </Button>
          <Button
            icon={copied ? 'check' : 'copy'}
            iconColor={copied ? '$statusUpFg' : undefined}
            onClick={copy}
            stacked
            variant="secondary"
          >
            {copied ? <Text color="$statusUpFg">복사됨</Text> : '복사'}
          </Button>
        </Flex>
        <Text
          as="output"
          color="$statusDownFg"
          display={state === 'failed' ? 'block' : 'none'}
          typography="devup24Caption12Medium"
          wordBreak="keep-all"
        >
          {state === 'failed' &&
            `복사하지 못했습니다. 선택된 코드를 ${shortcut}로 복사하거나 내려받아 주세요.`}
        </Text>
        <Checkbox
          checked={kept}
          label="복구 코드를 안전한 곳에 보관했습니다"
          onChange={(event) => onKept(event.currentTarget.checked)}
        />
      </VStack>
      <Flex justifyContent="flex-end">
        <Button disabled={!kept} onClick={onDone} touch>
          다 했습니다
        </Button>
      </Flex>
    </>
  )
}
