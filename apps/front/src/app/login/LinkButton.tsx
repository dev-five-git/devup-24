import { Flex, Text } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { Icon, type IconName } from '@/components/common/Icon'

export interface LinkButtonProps extends Omit<
  ComponentProps<'button'>,
  'color'
> {
  icon?: IconName
  h?: string | (string | null)[]
}

/** Text link styled action ("비밀번호를 잊었나요?", "방법 보기") as a native button. */
export function LinkButton({
  icon,
  h = '32px',
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Flex
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      alignItems="center"
      appearance="none"
      as="button"
      bg="transparent"
      border="none"
      borderRadius="4px"
      color="$link"
      cursor="pointer"
      gap="4px"
      h={h}
      p="0"
      type="button"
      {...props}
    >
      <Text
        overflowWrap="break-word"
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {children}
      </Text>
      {icon && <Icon bg="$link" name={icon} size="16px" />}
    </Flex>
  )
}
