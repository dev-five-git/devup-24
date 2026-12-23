'use client'

import { Box, Center, Flex, Image, Text, VStack } from '@devup-ui/react'
import {
  type ChangeEvent,
  type DragEvent,
  useId,
  useRef,
  useState,
} from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { type EditorLogo, logoError, sizeLabel } from '@/lib/status-page-editor'

import { readBase64, uploadFile } from './upload'

type Phase =
  | { kind: 'idle' }
  | { kind: 'over' }
  | { kind: 'sending'; name: string; percent: number; cancel: () => void }
  | { kind: 'failed'; message: string }

/**
 * 로고 (선택) of 08-2 (명세 11:20658): 처음 11:19000 · 끌어다 놓는 중 11:19011 · 올리는 중
 * 11:19020 · 올리기 실패 11:19041 · 올린 뒤 (the logo, its name and size, [바꾸기] [지우기]).
 */
export function LogoField({
  logo,
  onChange,
}: {
  logo: EditorLogo | null
  onChange: (logo: EditorLogo | null) => void
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()

  async function take(file: File) {
    const refused = logoError(file)
    if (refused) {
      setPhase({ kind: 'failed', message: refused })
      return
    }
    const data = await readBase64(file)
    const { cancel, done } = uploadFile(
      { data, mime: file.type, name: file.name },
      (percent) =>
        setPhase((p) => (p.kind === 'sending' ? { ...p, percent } : p)),
    )
    setPhase({ cancel, kind: 'sending', name: file.name, percent: 0 })
    try {
      const up = await done
      onChange({ name: up.name, size: up.size, url: up.url })
      setPhase({ kind: 'idle' })
    } catch (e) {
      setPhase(
        e instanceof DOMException
          ? { kind: 'idle' }
          : { kind: 'failed', message: (e as Error).message },
      )
    }
  }

  function picked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void take(file)
  }

  function over(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    if (phase.kind !== 'over') setPhase({ kind: 'over' })
  }

  function dropped(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void take(file)
    else setPhase({ kind: 'idle' })
  }

  const chooser = (
    <input
      ref={input}
      accept="image/png,image/svg+xml"
      aria-describedby={phase.kind === 'failed' ? errorId : undefined}
      aria-label="로고 파일 고르기"
      hidden
      onChange={picked}
      type="file"
    />
  )

  if (phase.kind === 'sending')
    return (
      <Flex
        alignItems="center"
        bg="$subtle"
        borderRadius="8px"
        gap="12px"
        p="16px"
      >
        <Flex bg="$muted" borderRadius="6px" boxSize="40px" flexShrink="0" />
        <VStack flex="1" gap="6px" minW="0">
          <Flex gap="8px">
            <Text
              color="$title"
              flex="1"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Body14Medium"
              whiteSpace="nowrap"
            >
              {phase.name}
            </Text>
            <Text
              color="$sub"
              typography="devup24Caption12Medium"
              whiteSpace="pre"
            >
              {`${phase.percent}%`}
            </Text>
          </Flex>
          <Box
            aria-label="로고 올리는 중"
            as="progress"
            clipPath="inset(50%)"
            h="1px"
            max={100}
            overflow="hidden"
            pos="absolute"
            value={phase.percent}
            w="1px"
          />
          <Flex aria-hidden bg="$muted" borderRadius="3px" h="6px">
            <Box
              bg="$primary"
              borderRadius="3px"
              h="6px"
              style={{ width: `${phase.percent}%` }}
            />
          </Flex>
        </VStack>
        <Button onClick={phase.cancel} size="sm" variant="ghost">
          취소
        </Button>
      </Flex>
    )

  const failure = phase.kind === 'failed' && (
    <Flex alignItems="center" gap="4px" id={errorId} role="alert">
      <Icon bg="$statusDownFg" name="warning-circle-fill" size="16px" />
      <Text
        color="$statusDownFg"
        flex="1"
        typography="devup24Caption12Medium"
        wordBreak="keep-all"
      >
        {phase.message}
      </Text>
    </Flex>
  )

  if (logo)
    return (
      <VStack gap="8px">
        <Flex
          alignItems="center"
          flexWrap={['wrap', null, 'nowrap']}
          gap="12px"
        >
          <Center
            bg="$subtle"
            borderRadius="8px"
            flexShrink="0"
            h="64px"
            w="200px"
          >
            <Image
              alt=""
              maxH="40px"
              maxW="168px"
              objectFit="contain"
              src={logo.url}
            />
          </Center>
          <VStack flex="1" gap="2px" minW="0">
            <Text
              color="$title"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Body14Medium"
              whiteSpace="nowrap"
            >
              {logo.name}
            </Text>
            <Text color="$sub" typography="devup24Caption12Regular">
              {sizeLabel(logo.size)}
            </Text>
          </VStack>
          {/* Below 768 on a line of their own: beside the logo they went out of the card. */}
          <Flex gap="12px" w={['100%', null, 'auto']}>
            <Button
              onClick={() => input.current?.click()}
              size="sm"
              stacked
              variant="secondary"
            >
              바꾸기
            </Button>
            <Button
              onClick={() => onChange(null)}
              size="sm"
              stacked
              variant="ghost"
            >
              지우기
            </Button>
          </Flex>
          {chooser}
        </Flex>
        {failure}
      </VStack>
    )

  const isOver = phase.kind === 'over'
  return (
    <VStack gap="8px">
      <VStack
        alignItems="center"
        bg={isOver ? '$primarySubtle' : 'transparent'}
        border={
          isOver
            ? 'dashed 2px $primary'
            : phase.kind === 'failed'
              ? 'dashed 1.5px $statusDownFg'
              : 'dashed 1.5px $strong'
        }
        borderRadius="8px"
        gap="8px"
        onDragLeave={() => setPhase({ kind: 'idle' })}
        onDragOver={over}
        onDrop={dropped}
        px="24px"
        py={isOver ? '27.5px' : '28px'}
      >
        <Icon bg={isOver ? '$primary' : '$sub'} name="plus" size="24px" />
        {isOver ? (
          <Text color="$primary" typography="devup24Body14SemiBold">
            놓으면 올립니다
          </Text>
        ) : (
          <Flex
            alignItems="center"
            flexWrap="wrap"
            gap="4px"
            justifyContent="center"
          >
            <Text color="$textDefault" typography="devup24Body14Regular">
              여기에 끌어다 놓거나
            </Text>
            <Box
              _focusVisible={{
                outline: '2px solid $ring',
                outlineOffset: '2px',
              }}
              _hover={{ textDecoration: 'underline' }}
              appearance="none"
              as="button"
              bg="transparent"
              border="none"
              borderRadius="4px"
              color="$link"
              cursor="pointer"
              onClick={() => input.current?.click()}
              p="0"
              type="button"
              typography="devup24Body14SemiBold"
            >
              파일 고르기
            </Box>
          </Flex>
        )}
      </VStack>
      {failure}
      {chooser}
    </VStack>
  )
}
