import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Ref } from 'react'

import { Button } from '@/components/common/Button'
import { CopyField } from '@/components/common/CopyField'
import { escapeDialog } from '@/components/common/leave'
import { outsideDialog, pressBegins } from '@/components/common/outside'
import { TextLink } from '@/components/common/TextLink'
import { WindowClose } from '@/components/common/WindowClose'

export interface CommandDialogProps {
  title: string
  /** What the command does. */
  text: string
  command: string
  /** The part of the install guide about it. */
  doc?: { href: string; label: string }
  ref: Ref<HTMLDialogElement>
  onClose: () => void
}

/**
 * A command to run on the server, in a native modal dialog: 비밀번호를 잊었나요? (SCR-02-6, Figma
 * 11:1226) and 복구 코드도 없나요? (SCR-02-14, 31:65391).
 */
export function CommandDialog({
  title,
  text,
  command,
  doc,
  ref,
  onClose,
}: CommandDialogProps) {
  return (
    <Box
      ref={ref}
      aria-labelledby="command-title"
      as="dialog"
      bg="$surface"
      border="none"
      borderRadius="16px"
      boxShadow="0 16px 48px 0 #12121A33"
      maxW="calc(100% - 32px)"
      onCancel={escapeDialog}
      onClick={outsideDialog}
      onPointerDown={pressBegins}
      p="24px"
      selectors={{
        '&::backdrop': {
          bg: 'color-mix(in srgb, var(--inverse) 48%, transparent)',
        },
      }}
      w="520px"
    >
      <VStack gap="24px">
        <Flex alignItems="center" gap="8px">
          <Text
            as="h2"
            color="$title"
            flex="1"
            id="command-title"
            m="0"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Heading20SemiBold"
            wordBreak="keep-all"
          >
            {title}
          </Text>
          <WindowClose onClick={onClose} />
        </Flex>
        <VStack gap="16px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {text}
          </Text>
          <CopyField command={command} />
          {doc && (
            <Flex>
              <TextLink
                external
                href={doc.href}
                icon="arrow-up-right"
                size="md"
              >
                {doc.label}
              </TextLink>
            </Flex>
          )}
        </VStack>
        <Flex alignItems="center" justifyContent="flex-end">
          <Button
            onClick={onClose}
            touch
            variant={doc ? 'secondary' : 'primary'}
          >
            닫기
          </Button>
        </Flex>
      </VStack>
    </Box>
  )
}
