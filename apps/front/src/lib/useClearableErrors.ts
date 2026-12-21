import { type FormEvent, useState } from 'react'

/**
 * Field errors that go away as soon as that field is edited (D2 Text Field 설명): put the
 * returned onInput on the <form>. Errors are keyed by input name; a new answer (a different
 * `answer` value, e.g. the action state) shows them again.
 */
export function useClearableErrors(
  errors: Record<string, string | undefined>,
  answer: unknown,
): [
  Record<string, string | undefined>,
  (event: FormEvent<HTMLFormElement>) => void,
] {
  const [edited, setEdited] = useState<{ answer: unknown; names: string[] }>({
    answer,
    names: [],
  })
  const names = edited.answer === answer ? edited.names : []
  const visible = Object.fromEntries(
    Object.entries(errors).filter(([name]) => !names.includes(name)),
  )
  function onInput(event: FormEvent<HTMLFormElement>) {
    const target = event.target
    if (!(
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
    ))
      return
    const { name } = target
    if (!errors[name] || names.includes(name)) return
    setEdited({ answer, names: [...names, name] })
  }
  return [visible, onInput]
}
