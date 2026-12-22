'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { logout } from '@/actions/account'
import { PASSWORD_CHANGED } from '@/actions/account-state'
import { Icon, type IconName } from '@/components/common/Icon'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { leaveFor } from '@/lib/leave-for'

import { PasswordDialog } from './PasswordDialog'

export interface AccountMenuProps {
  username: string
  /** chip: PC header (admin ▾); icon: Mobile 360 top bar, a 44px button. */
  variant: 'chip' | 'icon'
}

/**
 * 계정 메뉴 (SCR-02-7, Figma 12:7500): admin ▾ opens 비밀번호 바꾸기 and 로그아웃.
 * ↑↓ move between the items, Esc closes and returns focus to the button, a press
 * outside closes. 비밀번호 바꾸기 opens SCR-02-8; success shows the 02-11 toast.
 */
export function AccountMenu({ username, variant }: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const [changed, setChanged] = useState(0)
  const focusOn = useRef<'first' | 'last' | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()

  const items = () => [
    ...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
  ]

  function show(focus: 'first' | 'last') {
    focusOn.current = focus
    setOpen(true)
  }

  // Once the menu has rendered open, move focus into it.
  useEffect(() => {
    if (!open || !focusOn.current) return
    const list = items()
    ;(focusOn.current === 'first' ? list[0] : list.at(-1))?.focus()
    focusOn.current = null
  }, [open])

  function hide(returnFocus: boolean) {
    setOpen(false)
    if (returnFocus) button.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      const target = event.target as Node
      if (!menu.current?.contains(target) && !button.current?.contains(target))
        setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function toggle() {
    if (open) hide(false)
    else show('first')
  }

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      show(event.key === 'ArrowDown' ? 'first' : 'last')
    }
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLElement)
    const move: Record<string, number> = {
      ArrowDown: (at + 1) % list.length,
      ArrowUp: (at - 1 + list.length) % list.length,
      End: list.length - 1,
      Home: 0,
    }
    if (event.key in move) {
      event.preventDefault()
      list[move[event.key]]?.focus()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      hide(true)
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  function changePassword() {
    setOpen(false)
    // The dialog gives focus back to whatever had it when it opened: make that the
    // account button (the menu item is about to be hidden).
    button.current?.focus()
    const box = dialog.current
    box?.showModal()
    // 02-8: the first field has focus (showModal would pick the ✕ before it).
    box
      ?.querySelector<HTMLInputElement>('input[name="currentPassword"]')
      ?.focus()
  }

  const done = useCallback(() => setChanged((n) => n + 1), [])
  const closed = useCallback(() => button.current?.focus(), [])

  const item = (icon: IconName, label: string) => (
    <>
      <Icon bg="$textDefault" name={icon} size="16px" />
      <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
        {label}
      </Text>
    </>
  )

  return (
    <Box pos="relative">
      {variant === 'chip' ? (
        <Flex
          ref={button}
          _active={{ bg: '$muted' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ bg: '$subtle' }}
          alignItems="center"
          appearance="none"
          aria-controls={id}
          aria-expanded={open}
          aria-haspopup="menu"
          as="button"
          bg="transparent"
          border="solid 1px $borderDefault"
          borderRadius="8px"
          color="inherit"
          cursor="pointer"
          fontFamily="inherit"
          fontSize="inherit"
          gap="8px"
          h="36px"
          onClick={toggle}
          onKeyDown={onButtonKey}
          pl="8px"
          pr="12px"
          py="0"
          selectors={{
            '&[aria-expanded="true"]': {
              outline: '2px solid $ring',
              outlineOffset: '-1px',
            },
          }}
          type="button"
        >
          <Icon bg="$sub" name="user-circle" size="20px" />
          <Text
            color="$title"
            typography="devup24Body14Medium"
            whiteSpace="pre"
          >
            {username}
          </Text>
          <Icon bg="$sub" name="caret-down" size="16px" />
        </Flex>
      ) : (
        <Flex
          ref={button}
          _active={{ bg: '$pressed' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ bg: '$muted' }}
          alignItems="center"
          appearance="none"
          aria-controls={id}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={`계정 ${username}`}
          as="button"
          bg="transparent"
          border="none"
          borderRadius="8px"
          boxSize="44px"
          cursor="pointer"
          justifyContent="center"
          onClick={toggle}
          onKeyDown={onButtonKey}
          p="0"
          type="button"
        >
          <Icon bg="$textDefault" name="user-circle" size="24px" />
        </Flex>
      )}
      <VStack
        ref={menu}
        aria-label="계정"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="10px"
        boxShadow="0 8px 24px 0 #12121A29"
        data-motion="menu"
        data-state={open ? 'open' : 'closed'}
        display={open ? 'flex' : 'none'}
        gap="2px"
        id={id}
        onKeyDown={onMenuKey}
        p="6px"
        pos="absolute"
        right="0"
        role="menu"
        top="calc(100% + 6px)"
        w="220px"
        zIndex="20"
      >
        <VStack gap="2px" px="10px" py="8px">
          <Text
            color="$title"
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
          >
            {username}
          </Text>
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
          >
            관리자
          </Text>
        </VStack>
        <Box py="4px">
          <Box as="hr" bg="$borderDefault" border="none" h="1px" m="0" />
        </Box>
        <Flex
          // Written out, not spread: devup-ui extracts literal props only. The ring shows for
          // the keyboard alone (:focus-visible, 04-M 검수 17:28).
          _active={{ bg: '$muted' }}
          _focusVisible={{
            bg: '$subtle',
            outline: '2px solid $ring',
            outlineOffset: '-2px',
          }}
          _hover={{ bg: '$subtle' }}
          alignItems="center"
          appearance="none"
          as="button"
          bg="transparent"
          border="none"
          borderRadius="6px"
          cursor="pointer"
          gap="10px"
          h={['44px', null, null, '40px']}
          onClick={changePassword}
          px="10px"
          role="menuitem"
          tabIndex={-1}
          textAlign="left"
          type="button"
          w="100%"
        >
          {item('key', '비밀번호 바꾸기')}
        </Flex>
        <form action={async () => leaveFor(await logout())}>
          <Flex
            _active={{ bg: '$muted' }}
            _focusVisible={{
              bg: '$subtle',
              outline: '2px solid $ring',
              outlineOffset: '-2px',
            }}
            _hover={{ bg: '$subtle' }}
            alignItems="center"
            appearance="none"
            as="button"
            bg="transparent"
            border="none"
            borderRadius="6px"
            cursor="pointer"
            gap="10px"
            h={['44px', null, null, '40px']}
            px="10px"
            role="menuitem"
            tabIndex={-1}
            textAlign="left"
            type="submit"
            w="100%"
          >
            {item('sign-out', '로그아웃')}
          </Flex>
        </form>
      </VStack>
      <PasswordDialog
        ref={dialog}
        onClosed={closed}
        onDone={done}
        titleId={`${id}-title`}
      />
      <ToastRegion>
        {changed > 0 && (
          <Toast key={changed} text={PASSWORD_CHANGED} tone="success" />
        )}
      </ToastRegion>
    </Box>
  )
}
