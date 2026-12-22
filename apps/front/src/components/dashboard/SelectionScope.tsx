'use client'

import { VStack } from '@devup-ui/react'
import {
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
} from 'react'

import type { BulkState } from '@/app/(admin)/bulk-state'
import { bulkToast, initialBulkState } from '@/app/(admin)/bulk-state'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'

import { type Selection, SelectionContext } from './selection'

type BulkAction = (state: BulkState, form: FormData) => Promise<BulkState>

const NONE: Selection = { count: 0, paused: 0 }

function rowBoxes(form: HTMLFormElement | null): HTMLInputElement[] {
  return [
    ...(form?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? []),
  ]
}

function selectAllBox(form: HTMLFormElement | null) {
  return form?.querySelector<HTMLInputElement>('input[data-select-all]')
}

/** Reads the checked rows and keeps the select-all box (checked / indeterminate) in step. */
function readSelection(form: HTMLFormElement | null): Selection {
  const boxes = rowBoxes(form)
  const checked = boxes.filter((b) => b.checked)
  const all = selectAllBox(form)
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

/**
 * SCR-03-9: the monitor table inside one form. Row checkboxes (name="ids") and the
 * select-all box (data-select-all) are server-rendered; this only counts them for 선택 막대
 * (SelectionBar, in the table's header row) and shows the result toast (11:5443). When the bar
 * goes away with the focus in it, the focus goes to the select-all box; while rows that could not
 * be changed keep the bar, it stays on the pressed button (명세 42:43631).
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
  // checked; the effect then re-checks the rows it could not change. With such rows the bar stays,
  // and the pressed button in it.
  if (finished !== state.id) {
    setFinished(state.id)
    if (!state.failedIds?.length) setSelection(NONE)
  }

  useEffect(() => {
    if (state.id === 0) return
    const left = checkOnly(form.current, state.failedIds ?? [])
    setSelection(left)
    // The pressed button lost the focus when it was disabled for the request.
    if (document.activeElement !== document.body) return
    const next =
      left.count > 0
        ? form.current?.querySelector<HTMLButtonElement>(
            `button[name="action"][value="${state.kind}"]`,
          )
        : selectAllBox(form.current)
    next?.focus({ preventScroll: true })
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
    selectAllBox(form.current)?.focus({ preventScroll: true })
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
        <SelectionContext value={{ ...selection, clear, pending }}>
          {children}
        </SelectionContext>
      </VStack>
      {/* Outside the form: React resets a form after its action, and a form reset empties <output>. Stays mounted so screen readers announce each result. */}
      <ToastRegion>
        {toast && (
          <Toast
            key={state.id}
            onClose={dismiss}
            text={toast.text}
            tone={danger ? 'danger' : 'success'}
          />
        )}
      </ToastRegion>
    </>
  )
}
