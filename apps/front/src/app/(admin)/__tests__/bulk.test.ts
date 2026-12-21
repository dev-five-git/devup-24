import { beforeEach, describe, expect, it, mock } from 'bun:test'

const post = mock()
mock.module('@/lib/api', () => ({ serverApi: async () => ({ post }) }))

const { refresh } = await import('next/cache')
const { bulkAction } = await import('../bulk')
const { bulkMessage, initialBulkState } = await import('../bulk-state')

function form(action: string, ids: string[]): FormData {
  const data = new FormData()
  data.set('action', action)
  for (const id of ids) data.append('ids', id)
  return data
}

beforeEach(() => {
  post.mockReset()
  ;(refresh as ReturnType<typeof mock>).mockClear()
})

describe('bulkAction', () => {
  it('pauses the checked monitors and refreshes the dashboard', async () => {
    post.mockResolvedValue({ data: { changed: 2 }, isError: false })
    const state = await bulkAction(
      initialBulkState,
      form('pause', ['4', '6', 'x', '-1']),
    )
    expect(post).toHaveBeenCalledWith('/api/monitors/bulk', {
      body: { action: 'pause', ids: [4, 6] },
    })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(state).toEqual({ done: { changed: 2, kind: 'pause' }, id: 1 })
    expect(bulkMessage(state)).toBe('2개를 일시 정지했습니다')
  })

  it('resumes, and counts what the API changed', async () => {
    post.mockResolvedValue({ data: { changed: 1 }, isError: false })
    const state = await bulkAction({ id: 4 }, form('resume', ['3']))
    expect(post.mock.calls[0][1]).toEqual({
      body: { action: 'resume', ids: [3] },
    })
    expect(state).toEqual({ done: { changed: 1, kind: 'resume' }, id: 5 })
    expect(bulkMessage(state)).toBe('1개를 다시 켰습니다')
  })

  it('does nothing without checked rows', async () => {
    const state = await bulkAction({ id: 2 }, form('pause', []))
    expect(state).toEqual({ id: 2 })
    expect(post).not.toHaveBeenCalled()
  })

  it('reports a failed request without refreshing', async () => {
    post.mockResolvedValue({ error: { code: 'not_found' }, isError: true })
    const state = await bulkAction(initialBulkState, form('pause', ['9']))
    expect(state).toEqual({ failed: true, id: 1 })
    expect(refresh).not.toHaveBeenCalled()
    expect(bulkMessage(state)).toBe(
      '바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    )
  })

  it('has nothing to say before a request', () => {
    expect(bulkMessage(initialBulkState)).toBeNull()
  })
})
