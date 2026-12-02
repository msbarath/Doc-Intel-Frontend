import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useHistoryStore } from '@/store/history'
import { clearActivity, deleteActivity, listActivity, recordActivity } from '@/api/activity'

vi.mock('@/api/activity', () => ({
  listActivity: vi.fn(() => Promise.resolve({ items: [], total: 0 })),
  recordActivity: vi.fn((entry: { kind: string; title: string; detail: string }) =>
    Promise.resolve({
      id: 'server-1',
      kind: entry.kind,
      title: entry.title,
      detail: entry.detail,
      created_at: '2026-09-24T00:00:00Z',
    }),
  ),
  deleteActivity: vi.fn(() => Promise.resolve()),
  clearActivity: vi.fn(() => Promise.resolve()),
}))

vi.mock('@/store/ui', () => ({
  useUiStore: { getState: () => ({ notify: vi.fn() }) },
}))

describe('useHistoryStore (server database)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useHistoryStore.setState({ entries: [], hydrated: false })
  })

  it('hydrate loads entries from the server', async () => {
    vi.mocked(listActivity).mockResolvedValueOnce({
      items: [
        { id: 'a1', kind: 'question', title: 'Q', detail: 'd', created_at: '2026-09-24T00:00:00Z' },
      ],
      total: 1,
    })
    useHistoryStore.getState().hydrate()
    await vi.waitFor(() => {
      expect(useHistoryStore.getState().hydrated).toBe(true)
    })
    const state = useHistoryStore.getState()
    expect(state.entries).toHaveLength(1)
    expect(state.entries[0]).toMatchObject({ id: 'a1', title: 'Q', createdAt: '2026-09-24T00:00:00Z' })
  })

  it('hydrate keeps optimistic rows added while loading', async () => {
    let resolveList!: (value: { items: never[]; total: number }) => void
    vi.mocked(listActivity).mockReturnValueOnce(
      new Promise<{ items: never[]; total: number }>((resolve) => {
        resolveList = resolve
      }),
    )
    useHistoryStore.getState().hydrate()
    useHistoryStore.getState().record({ kind: 'upload', title: 'f.pdf', detail: '1 KB' })
    expect(useHistoryStore.getState().entries).toHaveLength(1)
    expect(useHistoryStore.getState().entries[0]?.id.startsWith('pending-')).toBe(true)
    resolveList({ items: [], total: 0 })
    await vi.waitFor(() => {
      expect(useHistoryStore.getState().hydrated).toBe(true)
    })
  })

  it('record applies optimistically then reconciles the server id', async () => {
    useHistoryStore.getState().record({ kind: 'upload', title: 'f.pdf', detail: '1 KB' })
    expect(useHistoryStore.getState().entries).toHaveLength(1)
    await vi.waitFor(() => {
      expect(useHistoryStore.getState().entries[0]?.id).toBe('server-1')
    })
    expect(vi.mocked(recordActivity)).toHaveBeenCalledWith({
      kind: 'upload',
      title: 'f.pdf',
      detail: '1 KB',
    })
  })

  it('record rolls back when the server rejects', async () => {
    vi.mocked(recordActivity).mockRejectedValueOnce(new Error('offline'))
    useHistoryStore.getState().record({ kind: 'graph', title: 'G', detail: '' })
    await vi.waitFor(() => {
      expect(useHistoryStore.getState().entries).toHaveLength(0)
    })
  })

  it('remove deletes on the server and clear empties the log', async () => {
    useHistoryStore.setState({
      entries: [{ id: 'a1', kind: 'question', title: 'Q', detail: '', createdAt: '2026-01-01T00:00:00Z' }],
    })
    useHistoryStore.getState().remove('a1')
    expect(useHistoryStore.getState().entries).toHaveLength(0)
    expect(vi.mocked(deleteActivity)).toHaveBeenCalledWith('a1')

    useHistoryStore.setState({
      entries: [{ id: 'a2', kind: 'upload', title: 'U', detail: '', createdAt: '2026-01-01T00:00:00Z' }],
    })
    await useHistoryStore.getState().clear()
    expect(useHistoryStore.getState().entries).toHaveLength(0)
    expect(vi.mocked(clearActivity)).toHaveBeenCalled()
  })

  it('clear restores entries and rejects so callers toast failure themselves', async () => {
    vi.mocked(clearActivity).mockRejectedValueOnce(new Error('offline'))
    useHistoryStore.setState({
      entries: [{ id: 'a3', kind: 'upload', title: 'U', detail: '', createdAt: '2026-01-01T00:00:00Z' }],
    })
    await expect(useHistoryStore.getState().clear()).rejects.toThrow('offline')
    expect(useHistoryStore.getState().entries).toHaveLength(1)
  })
})
