import { beforeEach, describe, expect, it, mock } from 'bun:test'

const post = mock()
mock.module('@/lib/api', () => ({ serverApi: async () => ({ post }) }))

const { refresh, revalidatePath } = await import('next/cache')
const { bulkAction } = await import('@/actions/bulk')
const { bulkToast, initialBulkState } = await import('@/actions/bulk-state')

function form(action: string, ids: string[]): FormData {
  const data = new FormData()
  data.set('action', action)
  for (const id of ids) data.append('ids', id)
  return data
}

beforeEach(() => {
  post.mockReset()
  ;(refresh as ReturnType<typeof mock>).mockClear()
  ;(revalidatePath as ReturnType<typeof mock>).mockClear()
})

describe('bulkAction', () => {
  it('pauses the checked monitors and refreshes the dashboard', async () => {
    post.mockResolvedValue({ data: { changed: 2, failed: [] }, isError: false })
    const state = await bulkAction(
      initialBulkState,
      form('pause', ['4', '6', 'x', '-1']),
    )
    expect(post).toHaveBeenCalledWith('/api/monitors/bulk', {
      body: { action: 'pause', ids: [4, 6] },
    })
    expect(revalidatePath).toHaveBeenCalledTimes(1)
    expect(state).toEqual({
      changed: 2,
      failedIds: [],
      id: 1,
      kind: 'pause',
      total: 2,
    })
    expect(bulkToast(state)).toEqual({
      text: '2개를 일시 정지했습니다',
      tone: 'success',
    })
  })

  it('resumes, and counts what the API changed', async () => {
    post.mockResolvedValue({ data: { changed: 1, failed: [] }, isError: false })
    const state = await bulkAction({ id: 4 }, form('resume', ['3']))
    expect(post.mock.calls[0][1]).toEqual({
      body: { action: 'resume', ids: [3] },
    })
    expect(state).toEqual({
      changed: 1,
      failedIds: [],
      id: 5,
      kind: 'resume',
      total: 1,
    })
    expect(bulkToast(state)?.text).toBe('1개를 다시 켰습니다')
  })

  it('names the rows it could not change (2개 중 1개)', async () => {
    post.mockResolvedValue({
      data: { changed: 1, failed: [6] },
      isError: false,
    })
    const state = await bulkAction(initialBulkState, form('pause', ['4', '6']))
    expect(revalidatePath).toHaveBeenCalledTimes(1)
    expect(state.failedIds).toEqual([6])
    expect(bulkToast(state)).toEqual({
      text: '2개 중 1개를 일시 정지하지 못했습니다.',
      tone: 'danger',
    })
    expect(
      bulkToast({ changed: 0, failedIds: [3], id: 1, kind: 'resume', total: 2 })
        ?.text,
    ).toBe('2개 중 1개를 다시 켜지 못했습니다.')
  })

  it('does nothing without checked rows', async () => {
    const state = await bulkAction({ id: 2 }, form('pause', []))
    expect(state).toEqual({ id: 2 })
    expect(post).not.toHaveBeenCalled()
  })

  it('keeps every row when the request fails, without refreshing', async () => {
    post.mockResolvedValue({ error: { code: 'internal' }, isError: true })
    const state = await bulkAction(initialBulkState, form('pause', ['9', '10']))
    expect(state).toEqual({
      failedIds: [9, 10],
      id: 1,
      kind: 'pause',
      total: 2,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(bulkToast(state)).toEqual({
      text: '일시 정지하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      tone: 'danger',
    })
    expect(bulkToast({ ...state, kind: 'resume' })?.text).toBe(
      '다시 켜지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })

  const CLOSED = (n: number) =>
    `진행 중이던 장애 ${n}건을 감시 중지로 종료했습니다. 회복 알림은 보내지 않습니다.`
  it.each([
    ['none in 장애', 0, [], '2개를 일시 정지했습니다', undefined],
    ['one in 장애', 1, [], '2개를 일시 정지했습니다', CLOSED(1)],
    [
      'one in 장애, one not changed',
      1,
      [6],
      '2개 중 1개를 일시 정지하지 못했습니다.',
      CLOSED(1),
    ],
  ])(
    'says what the pause closed: %s',
    async (_, closed, failed, text, detail) => {
      post.mockResolvedValue({
        data: { changed: 2 - failed.length, closedIncidents: closed, failed },
        isError: false,
      })
      const state = await bulkAction(
        initialBulkState,
        form('pause', ['4', '6']),
      )
      const toast = bulkToast(state)
      expect([toast?.text, toast?.detail]).toEqual([text, detail])
      // The sidebar's 장애 이력 count goes down with it.
      expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
    },
  )

  it('has nothing to say before a request', () => {
    expect(bulkToast(initialBulkState)).toBeNull()
    expect(bulkToast({ id: 3, kind: 'pause' })).toBeNull()
  })
})

describe('dismissUpdate', () => {
  it('closes the version shown in the banner and re-renders', async () => {
    const { dismissUpdate } = await import('@/actions/update')
    post.mockResolvedValue({ data: { show: false } })
    const data = new FormData()
    data.set('version', '0.1.2')
    await dismissUpdate(data)
    expect(post).toHaveBeenCalledWith('/api/system/update/dismiss', {
      body: { version: '0.1.2' },
    })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('does nothing without a version', async () => {
    const { dismissUpdate } = await import('@/actions/update')
    await dismissUpdate(new FormData())
    expect(post).not.toHaveBeenCalled()
  })
})
