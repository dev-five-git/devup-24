import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, waitFor } from 'bun-test-env-dom'

import type { BulkState } from '@/actions/bulk-state'
import { Checkbox } from '@/components/common/Checkbox'

import { SelectionBar } from '../SelectionBar'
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
          <th>
            이름
            <SelectionBar />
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
    // Over the column names, which stay for screen readers; Tab reaches it after 모두 선택 and
    // before the first row (명세 42:43631).
    expect(c.querySelector('thead th:nth-child(2)')?.textContent).toBe(
      '이름2개 선택됨일시 정지다시 켜기선택 해제',
    )
    const order = [
      ...c.querySelectorAll<HTMLElement>('input, button:not(:disabled)'),
    ]
    expect(order.indexOf(button('일시 정지'))).toBe(order.indexOf(all) + 1)
    expect(order.indexOf(boxes[0])).toBe(order.indexOf(button('선택 해제')) + 1)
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
    expect(document.activeElement).toBe(all)
    expect(boxes.some((b) => b.checked)).toBe(false)
    expect(all.indeterminate).toBe(false)
    expect(c.textContent).not.toContain('선택됨')
  })

  it('sends the checked ids, then clears them and shows the toast (SCR-03-9-2)', async () => {
    const action = mock<Action>(async (state, form) => ({
      changed: form.getAll('ids').length,
      failedIds: [],
      id: state.id + 1,
      kind: 'pause',
      total: form.getAll('ids').length,
    }))
    const { all, boxes, button, c } = setup(action)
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
    // The bar went with its button: the focus is not lost.
    expect(document.activeElement).toBe(all)
    const form = action.mock.calls[0]?.[1]
    expect(form?.getAll('ids')).toEqual(['1', '2'])
    expect(form?.get('action')).toBe('pause')
    expect(boxes.some((b) => b.checked)).toBe(false)
    expect(c.textContent).not.toContain('선택됨')
    expect(c.querySelector('output button')).toBeNull()
  })

  it.each([
    ['일시 정지', '정지하는 중…', 1],
    ['다시 켜기', '켜는 중…', 2],
  ])('[%s] says %s, the other one nothing', async (label, waiting, row) => {
    const { promise, resolve } = Promise.withResolvers<void>()
    const action = mock<Action>(async (state) => {
      await promise
      return { ...state, id: state.id + 1 }
    })
    const { boxes, button, c } = setup(action)
    fireEvent.click(boxes[row])
    const pressed = button(label)
    await act(async () => {
      fireEvent.click(pressed)
    })
    expect(pressed.textContent).toBe(waiting)
    expect(pressed.getAttribute('aria-busy')).toBe('true')
    expect(c.querySelectorAll('[aria-busy=true]')).toHaveLength(1)
    await act(async () => resolve())
    expect(c.textContent).not.toContain(waiting)
  })

  it('keeps the failed rows checked and the toast open until closed', async () => {
    const action = mock<Action>(async (state) => ({
      failedIds: [3],
      id: state.id + 1,
      kind: 'resume',
      total: 1,
    }))
    const { all, boxes, button, c } = setup(action)
    fireEvent.click(boxes[2])
    await act(async () => {
      fireEvent.click(button('다시 켜기'))
    })
    await waitFor(() =>
      expect(c.querySelector('output')?.textContent).toBe(
        '다시 켜지 못했습니다잠시 뒤 다시 시도해 주세요.',
      ),
    )
    expect(action.mock.calls[0]?.[1].get('action')).toBe('resume')
    expect(boxes.map((b) => b.checked)).toEqual([false, false, true])
    expect(all.indeterminate).toBe(true)
    expect(c.textContent).toContain('1개 선택됨')
    expect(c.querySelector('output')).toMatchSnapshot()
    fireEvent.click(
      c.querySelector('output button[aria-label="닫기"]') as HTMLButtonElement,
    )
    expect(c.querySelector('output')?.textContent).toBe('')
  })

  it('says how many of the rows failed (2개 중 1개)', async () => {
    const action = mock<Action>(async (state) => ({
      changed: 1,
      failedIds: [2],
      id: state.id + 1,
      kind: 'pause',
      total: 2,
    }))
    const { boxes, button, c } = setup(action)
    fireEvent.click(boxes[0])
    fireEvent.click(boxes[1])
    await act(async () => {
      fireEvent.click(button('일시 정지'))
    })
    await waitFor(() =>
      expect(c.querySelector('output')?.textContent).toBe(
        '2개 중 1개를 일시 정지하지 못했습니다.',
      ),
    )
    expect(boxes.map((b) => b.checked)).toEqual([false, true, false])
    expect(c.textContent).toContain('1개 선택됨')
    // The bar stays, and the focus on the button that was pressed, ready for another try.
    expect(document.activeElement).toBe(button('일시 정지'))
  })
})
