'use client'

import { Center, Flex, Text, VStack } from '@devup-ui/react'
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { Link } from '@/components/common/Link'

import { Icon, type IconName } from './Icon'

export interface RowAction {
  label: string
  icon: IconName
  /** A link (편집, 수정 …) … */
  href?: string
  /** … or something done here (시험, 삭제 …). */
  onSelect?: () => void
  /** 삭제: red (04-M2). */
  danger?: boolean
  disabled?: boolean
  /** The id of the text that says why it cannot be done (OffButton). */
  why?: string
}

/** Room the menu needs under its button before it opens upward instead. */
const ROOM_BELOW = 180

/**
 * ⋯ of a table row under 1280 (폭별 전환 명세 32:26393, 검수 02:51): the row's buttons folded
 * into one 44 button that opens them as a menu, 삭제 in red, as 04-M2 does on the phone. The menu
 * is drawn in <body> from the first opening, fixed to the window, so neither the table's sideways
 * scroll nor the kept cells' layers can cover it; scrolling or resizing closes it. Keys as in the account menu: ↓/↑ open it and move, Home/End, Esc back to ⋯.
 */
export function RowMenu({
  label,
  actions,
}: {
  /** The row's name, for '‘이름’ 더 보기'. */
  label: string
  actions: RowAction[]
}) {
  const [at, setAt] = useState<CSSProperties | null>(null)
  const [used, setUsed] = useState(false)
  const focusOn = useRef<'first' | 'last' | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const open = at !== null

  const items = () => [
    ...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
  ]

  function show(focus: 'first' | 'last') {
    const box = button.current?.getBoundingClientRect()
    if (!box) return
    focusOn.current = focus
    setUsed(true)
    // A fixed box is placed from the window's edge inside the scroll bar; innerWidth has the bar
    // in it, which moved the menu off its button by that much (검수 11:59).
    const { clientHeight, clientWidth } = document.documentElement
    const right = clientWidth - box.right
    setAt(
      clientHeight - box.bottom >= ROOM_BELOW
        ? { right, top: box.bottom + 4 }
        : { bottom: clientHeight - box.top + 4, right },
    )
  }

  function hide(returnFocus: boolean) {
    setAt(null)
    if (returnFocus) button.current?.focus()
  }

  // Once open, focus goes in; a press elsewhere, a scroll or a resize closes it.
  useEffect(() => {
    if (!open) return
    const list = items()
    ;(focusOn.current === 'last' ? list.at(-1) : list[0])?.focus()
    focusOn.current = null
    function outside(event: PointerEvent) {
      const target = event.target as Node
      if (!menu.current?.contains(target) && !button.current?.contains(target))
        setAt(null)
    }
    function away() {
      setAt(null)
    }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('scroll', away, true)
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('scroll', away, true)
      window.removeEventListener('resize', away)
    }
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
    const now = list.indexOf(document.activeElement as HTMLElement)
    const move: Record<string, number> = {
      ArrowDown: (now + 1) % list.length,
      ArrowUp: (now - 1 + list.length) % list.length,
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
      setAt(null)
    }
  }

  function pick(action: RowAction) {
    if (action.why) return
    hide(true)
    action.onSelect?.()
  }

  const body = (action: RowAction) => (
    <>
      <Icon
        bg={
          action.disabled || action.why
            ? '$disabled'
            : action.danger
              ? '$danger'
              : '$textDefault'
        }
        name={action.icon}
        size="16px"
      />
      <Text
        color={
          action.disabled || action.why
            ? '$disabled'
            : action.danger
              ? '$danger'
              : '$title'
        }
        typography="devup24Body14Medium"
        whiteSpace="pre"
      >
        {action.label}
      </Text>
    </>
  )

  return (
    <>
      <Center
        ref={button}
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$muted' }}
        appearance="none"
        aria-controls={id}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`‘${label}’ 더 보기`}
        as="button"
        bg="transparent"
        border="none"
        borderRadius="8px"
        boxSize="44px"
        cursor="pointer"
        onClick={toggle}
        onKeyDown={onButtonKey}
        p="0"
        type="button"
      >
        <Icon bg="$title" name="dots-three" size="20px" />
      </Center>
      {used &&
        createPortal(
          <VStack
            ref={menu}
            aria-label={`‘${label}’ 메뉴`}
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
            pos="fixed"
            role="menu"
            style={at ?? undefined}
            w="180px"
            zIndex="30"
          >
            {actions.map((action) =>
              action.href ? (
                <Flex
                  key={action.label}
                  _active={{ bg: '$pressed' }}
                  _focusVisible={{
                    outline: '2px solid $ring',
                    outlineOffset: '-2px',
                  }}
                  _hover={{ bg: '$subtle' }}
                  alignItems="center"
                  as={Link}
                  borderRadius="6px"
                  gap="10px"
                  h={['44px', null, null, '40px']}
                  props={{
                    href: action.href,
                    onClick: () => hide(false),
                    role: 'menuitem',
                    tabIndex: -1,
                  }}
                  px="10px"
                  textDecoration="none"
                >
                  {body(action)}
                </Flex>
              ) : (
                <Flex
                  key={action.label}
                  _active={{ bg: action.why ? 'transparent' : '$pressed' }}
                  _disabled={{ bg: 'transparent', cursor: 'not-allowed' }}
                  _focusVisible={{
                    outline: '2px solid $ring',
                    outlineOffset: '-2px',
                  }}
                  _hover={{ bg: action.why ? 'transparent' : '$subtle' }}
                  alignItems="center"
                  appearance="none"
                  aria-describedby={action.why}
                  aria-disabled={action.why ? true : undefined}
                  as="button"
                  bg="transparent"
                  border="none"
                  borderRadius="6px"
                  cursor={action.why ? 'not-allowed' : 'pointer'}
                  disabled={action.disabled}
                  gap="10px"
                  h={['44px', null, null, '40px']}
                  onClick={() => pick(action)}
                  px="10px"
                  role="menuitem"
                  tabIndex={-1}
                  type="button"
                  w="100%"
                >
                  {body(action)}
                </Flex>
              ),
            )}
          </VStack>,
          document.body,
        )}
    </>
  )
}
