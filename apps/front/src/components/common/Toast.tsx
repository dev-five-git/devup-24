'use client'

import { Center, Flex, keyframes, Text } from '@devup-ui/react'
import { useRef } from 'react'

import { Icon } from './Icon'
import { leave } from './leave'

// 움직임 명세 32:26392: 8px up in 200ms. `translate` moves it on top of the centring transform.
const toastIn = keyframes({
  '0%': { opacity: 0, translate: '0 8px' },
  '100%': { opacity: 1, translate: '0 0' },
})

/** How long a success toast stays (fade included). */
export const TOAST_MS = 4000

// In over the first 200ms (5%) and out over the last 150ms (3.75%) of the 4 seconds.
const toastLife = keyframes({
  '0%': { opacity: 0, translate: '0 8px' },
  '5%': { opacity: 1, translate: '0 0' },
  '96.25%': { opacity: 1 },
  '100%': { opacity: 0, visibility: 'hidden' },
})

export interface ToastProps {
  tone: 'success' | 'danger'
  text: string
  /** ✕ of a danger toast; it stays until closed. */
  onClose?: () => void
}

/**
 * Toast (Figma 11:5443, 12:10460): bottom centre inside ToastRegion. Success fades after
 * 4 seconds; danger has a red icon and ✕ and stays until closed.
 */
export function Toast({ tone, text, onClose }: ToastProps) {
  const danger = tone === 'danger'
  const self = useRef<HTMLDivElement>(null)
  // ✕ fades it over 150ms before it is taken away.
  function close() {
    if (self.current) leave(self.current, () => onClose?.())
  }
  return (
    <Flex
      ref={self}
      alignItems="center"
      animation={
        danger
          ? `${toastIn} 200ms ease-out`
          : `${toastLife} ${TOAST_MS}ms ease-out forwards`
      }
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="8px"
      boxShadow="0 8px 24px 0 #12121A29"
      data-motion="toast"
      data-tone={tone}
      gap="8px"
      pl="16px"
      pointerEvents={danger ? 'auto' : 'none'}
      pr={danger ? '8px' : '16px'}
      py={danger ? '8px' : '12px'}
      transform="translateX(-50%)"
    >
      <Icon
        bg={danger ? '$danger' : '$statusUpFg'}
        name={danger ? 'x-circle-fill' : 'check-circle-fill'}
        size="20px"
      />
      <Text color="$title" typography="devup24Body14SemiBold" whiteSpace="pre">
        {text}
      </Text>
      {danger && (
        <Center
          _active={{ bg: '$pressed' }}
          _focusVisible={{
            outline: '2px solid $ring',
            outlineOffset: '2px',
          }}
          _hover={{ bg: '$muted' }}
          appearance="none"
          aria-label="닫기"
          as="button"
          bg="transparent"
          border="none"
          borderRadius="6px"
          boxSize="28px"
          cursor="pointer"
          onClick={close}
          p="0"
          type="button"
        >
          <Icon bg="$sub" name="x" size="16px" />
        </Center>
      )}
    </Flex>
  )
}
