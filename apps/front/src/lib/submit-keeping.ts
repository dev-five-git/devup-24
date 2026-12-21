import { type FormEvent, startTransition } from 'react'

/**
 * Submits a form to a useActionState action without React's reset afterwards: a form whose
 * action prop is a function is emptied once the action runs, so a refused save would lose
 * what was typed (05-6 keeps every value; 07-3, 08-1 the same).
 */
export function submitKeeping(dispatch: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    startTransition(() => dispatch(data))
  }
}
