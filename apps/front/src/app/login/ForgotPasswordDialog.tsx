import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import type { Ref } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'

import { CopyButton } from '../setup/CopyButton'

export const RESET_PASSWORD_DOC =
  'https://github.com/dev-five-git/devup-24#비밀번호-다시-정하기'

export interface ForgotPasswordDialogProps {
  command: string
  ref: Ref<HTMLDialogElement>
  onClose: () => void
}

/** SCR-02-6 비밀번호를 잊었을 때 안내 (Figma 11:1226), a native modal dialog. */
export function ForgotPasswordDialog({
  command,
  ref,
  onClose,
}: ForgotPasswordDialogProps) {
  return (
    <Box
      ref={ref}
      aria-labelledby="forgot-title"
      as="dialog"
      bg="$surface"
      border="none"
      borderRadius="16px"
      boxShadow="0 16px 48px 0 #12121A33"
      maxW="calc(100% - 32px)"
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
            id="forgot-title"
            m="0"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Heading20SemiBold"
            wordBreak="keep-all"
          >
            비밀번호를 잊었나요?
          </Text>
          <Center
            _active={{ bg: '$pressed' }}
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
            _hover={{ bg: '$muted' }}
            appearance="none"
            aria-label="닫기"
            as="button"
            bg="transparent"
            border="none"
            borderRadius="8px"
            boxSize="36px"
            cursor="pointer"
            flexShrink="0"
            onClick={onClose}
            p="0"
            type="button"
          >
            <Icon bg="$sub" name="x" size="20px" />
          </Center>
        </Flex>
        <VStack gap="16px">
          <Text
            color="$textDefault"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            서버에서 아래 명령을 실행하면 새 임시 비밀번호가 나옵니다. 이 계정의
            로그인은 모두 끊깁니다.
          </Text>
          <Flex alignItems="center" gap="8px">
            <Flex
              alignItems="center"
              bg="$subtle"
              border="solid 1px $borderDefault"
              borderRadius="8px"
              flex="1"
              h="40px"
              minW="0"
              overflowX="auto"
              px="12px"
            >
              <Text
                as="code"
                color="$title"
                typography="devup24Body14Medium"
                whiteSpace="nowrap"
              >
                {command}
              </Text>
            </Flex>
            <CopyButton text={command} />
          </Flex>
          <Flex
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
            alignItems="center"
            alignSelf="flex-start"
            as="a"
            borderRadius="4px"
            color="$link"
            gap="4px"
            h="32px"
            href={RESET_PASSWORD_DOC}
            rel="noreferrer"
            target="_blank"
            textDecoration="none"
          >
            <Text typography="devup24Body14SemiBold" whiteSpace="pre">
              설치 문서: 비밀번호 다시 정하기
            </Text>
            <Icon bg="$link" name="arrow-up-right" size="16px" />
          </Flex>
        </VStack>
        <Flex alignItems="center" justifyContent="flex-end">
          <Button onClick={onClose} variant="secondary">
            닫기
          </Button>
        </Flex>
      </VStack>
    </Box>
  )
}
