'use client'

import { Box, Center, Flex, keyframes, Text, VStack } from '@devup-ui/react'
import {
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
} from 'react'

import type { BulkState } from '@/app/(admin)/bulk-state'
import { bulkToast, initialBulkState } from '@/app/(admin)/bulk-state'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'

type BulkAction = (state: BulkState, form: FormData) => Promise<BulkState>

interface Selection {
  count: number
  paused: number
}

const NONE: Selection = { count: 0, paused: 0 }

function rowBoxes(form: HTMLFormElement | null): HTMLInputElement[] {
  return [
    ...(form?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? []),
  ]
}

/** Reads the checked rows and keeps the select-all box (checked / indeterminate) in step. */
function readSelection(form: HTMLFormElement | null): Selection {
  const boxes = rowBoxes(form)
  const checked = boxes.filter((b) => b.checked)
  const all = form?.querySelector<HTMLInputElement>('input[data-select-all]')
  if (all) {
    all.checked = boxes.length > 0 && checked.length === boxes.length
    all.indeterminate = checked.length > 0 && checked.length < boxes.length
  }
  return {
    count: checked.length,
    paused: checked.filter((b) => b.dataset.paused === 'true').length,
  }
}

function uncheckAll(form: HTMLFormElement | null) {
  for (const box of rowBoxes(form)) box.checked = false
  readSelection(form)
}

/** Checks exactly these rows (the ones a request could not change) and reads the result. */
function checkOnly(form: HTMLFormElement | null, ids: number[]): Selection {
  for (const box of rowBoxes(form))
    box.checked = ids.includes(Number(box.value))
  return readSelection(form)
}

const toastIn = keyframes({
  '0%': { opacity: 0, transform: 'translate(-50%, 8px)' },
  '100%': { opacity: 1, transform: 'translate(-50%, 0)' },
})

const toastLife = keyframes({
  '0%': { opacity: 0, transform: 'translate(-50%, 8px)' },
  '6%': { opacity: 1, transform: 'translate(-50%, 0)' },
  '90%': { opacity: 1, transform: 'translate(-50%, 0)' },
  '100%': { opacity: 0, transform: 'translate(-50%, 0)', visibility: 'hidden' },
})

/**
 * SCR-03-9: the monitor table inside one form. Row checkboxes (name="ids") and the
 * select-all box (data-select-all) are server-rendered; this only counts them, shows
 * 선택 막대 (11:4597) and the result toast (11:5443).
 */
export function SelectionScope({
  action,
  children,
}: {
  action: BulkAction
  children: ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, initialBulkState)
  const [selection, setSelection] = useState<Selection>(NONE)
  const [finished, setFinished] = useState(state.id)
  const [dismissed, setDismissed] = useState(0)
  const form = useRef<HTMLFormElement>(null)

  // React resets the form after every action, so a finished request starts from nothing
  // checked; the effect then re-checks the rows it could not change.
  if (finished !== state.id) {
    setFinished(state.id)
    setSelection(NONE)
  }

  useEffect(() => {
    if (state.id === 0) return
    const failed = state.failedIds ?? []
    const left = checkOnly(form.current, failed)
    if (failed.length > 0) setSelection(left)
  }, [state])

  function change(event: React.ChangeEvent<HTMLElement>) {
    const target = event.target
    if (
      target instanceof HTMLInputElement &&
      target.dataset.selectAll !== undefined
    )
      for (const box of rowBoxes(form.current)) box.checked = target.checked
    setSelection(readSelection(form.current))
  }

  function clear() {
    uncheckAll(form.current)
    setSelection(NONE)
  }

  function dismiss() {
    setDismissed(state.id)
  }

  const toast = dismissed === state.id ? null : bulkToast(state)
  const danger = toast?.tone === 'danger'
  return (
    <>
      <VStack
        ref={form}
        action={formAction}
        as="form"
        gap="24px"
        onChange={change}
        w="100%"
      >
        {selection.count > 0 && (
          <Flex
            alignItems="center"
            bg="$primarySubtle"
            border="solid 1px $primary"
            borderRadius="8px"
            gap="8px"
            pl="16px"
            pr="8px"
            py="8px"
            w="100%"
          >
            <Text
              color="$title"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
            >
              {`${selection.count}개 선택됨`}
            </Text>
            <Box flex="1" />
            <Button
              disabled={pending || selection.paused === selection.count}
              icon="pause"
              name="action"
              size="sm"
              type="submit"
              value="pause"
              variant="secondary"
            >
              일시 정지
            </Button>
            <Button
              disabled={pending || selection.paused === 0}
              icon="play"
              name="action"
              size="sm"
              type="submit"
              value="resume"
              variant="secondary"
            >
              다시 켜기
            </Button>
            <Button onClick={clear} size="sm" variant="ghost">
              선택 해제
            </Button>
          </Flex>
        )}
        {children}
      </VStack>
      {/* Outside the form: React resets a form after its action, and a form reset empties <output>. Stays mounted so screen readers announce each result. */}
      <Box
        as="output"
        bottom="32px"
        left="50%"
        pointerEvents="none"
        pos="fixed"
        zIndex="10"
      >
        {toast && (
          <Flex
            key={state.id}
            alignItems="center"
            animation={
              danger
                ? `${toastIn} 240ms ease-out forwards`
                : `${toastLife} 4s ease-out forwards`
            }
            bg="$surface"
            border="solid 1px $borderDefault"
            borderRadius="8px"
            boxShadow="0 8px 24px 0 #12121A29"
            gap="8px"
            pl="16px"
            pointerEvents={danger ? 'auto' : 'none'}
            pr={danger ? '8px' : '16px'}
            py={danger ? '8px' : '12px'}
          >
            <Icon
              bg={danger ? '$danger' : '$statusUpFg'}
              name={danger ? 'x-circle-fill' : 'check-circle-fill'}
              size="20px"
            />
            <Text
              color="$title"
              typography="devup24Body14SemiBold"
              whiteSpace="pre"
            >
              {toast.text}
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
                onClick={dismiss}
                p="0"
                type="button"
              >
                <Icon bg="$sub" name="x" size="16px" />
              </Center>
            )}
          </Flex>
        )}
      </Box>
    </>
  )
}
