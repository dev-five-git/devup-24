import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, waitFor } from 'bun-test-env-dom'

import type { BulkState } from '@/app/(admin)/bulk-state'
import { Checkbox } from '@/components/common/Checkbox'

import { SelectionScope } from '../SelectionScope'

type Action = (state: BulkState, form: FormData) => Promise<BulkState>

/** Three rows; the third is already paused. */
function Rows() {
  return (
    <table>
      <thead>
        <tr>
          <th>
            <Checkbox data-select-all="" hideLabel label="모두 선택" />
          </th>
        </tr>
      </thead>
      <tbody>
        {[1, 2, 3].map((id) => (
          <tr key={id}>
            <td>
              <Checkbox
                data-paused={id === 3}
                hideLabel
                label={`대상 ${id} 선택`}
                name="ids"
                value={String(id)}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function setup(action = mock<Action>(async (state) => state)) {
  const c = render(
    <SelectionScope action={action}>
      <Rows />
    </SelectionScope>,
  ).container
  const boxes = [...c.querySelectorAll<HTMLInputElement>('input[name="ids"]')]
  const all = c.querySelector('input[data-select-all]') as HTMLInputElement
  const button = (label: string) =>
    [...c.querySelectorAll('button')].find(
      (b) => b.textContent === label,
    ) as HTMLButtonElement
  return { action, all, boxes, button, c }
}

describe('SelectionScope', () => {
  it('shows 선택 막대 with the count once a row is checked (SCR-03-9)', () => {
    const { all, boxes, button, c } = setup()
    expect(c.textContent).not.toContain('선택됨')
    fireEvent.click(boxes[0])
    fireEvent.click(boxes[1])
    expect(c.textContent).toContain('2개 선택됨')
    expect(all.indeterminate).toBe(true)
    expect(all.checked).toBe(false)
    expect(button('일시 정지').disabled).toBe(false)
    expect(button('다시 켜기').disabled).toBe(true)
    expect(c).toMatchSnapshot()
  })

  it('selects and clears every row from the header box', () => {
    const { all, boxes, button, c } = setup()
    fireEvent.click(all)
    expect(boxes.every((b) => b.checked)).toBe(true)
    expect(all.indeterminate).toBe(false)
    expect(all.checked).toBe(true)
    expect(c.textContent).toContain('3개 선택됨')
    expect(button('다시 켜기').disabled).toBe(false)
    fireEvent.click(all)
    expect(boxes.some((b) => b.checked)).toBe(false)
    expect(c.textContent).not.toContain('선택됨')
  })

  it('offers only 다시 켜기 when every checked row is paused', () => {
    const { boxes, button } = setup()
    fireEvent.click(boxes[2])
    expect(button('일시 정지').disabled).toBe(true)
    expect(button('다시 켜기').disabled).toBe(false)
  })

  it('선택 해제 unchecks everything', () => {
    const { all, boxes, button, c } = setup()
    fireEvent.click(boxes[0])
    fireEvent.click(button('선택 해제'))
    expect(boxes.some((b) => b.checked)).toBe(false)
    expect(all.indeterminate).toBe(false)
    expect(c.textContent).not.toContain('선택됨')
  })

  it('sends the checked ids, then clears them and shows the toast (SCR-03-9-2)', async () => {
    const action = mock<Action>(async (state, form) => ({
      done: { changed: form.getAll('ids').length, kind: 'pause' },
      id: state.id + 1,
    }))
    const { boxes, button, c } = setup(action)
    fireEvent.click(boxes[0])
    fireEvent.click(boxes[1])
    await act(async () => {
      fireEvent.click(button('일시 정지'))
    })
    await waitFor(() =>
      expect(c.querySelector('output')?.textContent).toBe(
        '2개를 일시 정지했습니다',
      ),
    )
    const form = action.mock.calls[0]?.[1]
    expect(form?.getAll('ids')).toEqual(['1', '2'])
    expect(form?.get('action')).toBe('pause')
    expect(boxes.some((b) => b.checked)).toBe(false)
    expect(c.textContent).not.toContain('선택됨')
  })

  it('says the request failed and starts over with nothing checked', async () => {
    const action = mock<Action>(async (state) => ({
      failed: true,
      id: state.id + 1,
    }))
    const { all, boxes, button, c } = setup(action)
    fireEvent.click(boxes[2])
    await act(async () => {
      fireEvent.click(button('다시 켜기'))
    })
    await waitFor(() =>
      expect(c.querySelector('output')?.textContent).toBe(
        '바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      ),
    )
    expect(action.mock.calls[0]?.[1].get('action')).toBe('resume')
    expect(boxes.some((box) => box.checked)).toBe(false)
    expect(all.indeterminate).toBe(false)
    expect(c.textContent).not.toContain('선택됨')
  })
})
