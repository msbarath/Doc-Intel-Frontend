import apiClient from '@/api/client'
import type { ApiActivity, ApiActivityList } from '@/api/types'

export type ActivityKind = 'question' | 'upload' | 'comparison' | 'synthesis' | 'graph'

/** List the caller's workspace activity, newest first (server database). */
export const listActivity = async function listActivity(
  kind?: ActivityKind | 'all',
  limit = 500,
): Promise<ApiActivityList> {
  const params: Record<string, string | number> = { limit }
  if (kind != null && kind !== 'all') {
    params['kind'] = kind
  }
  return (await apiClient.get<ApiActivityList>('/activity', { params })).data
}

/** Record one workspace action in the server database. */
export const recordActivity = async function recordActivity(entry: {
  readonly kind: ActivityKind
  readonly title: string
  readonly detail: string
}): Promise<ApiActivity> {
  return (await apiClient.post<ApiActivity>('/activity', entry)).data
}

/** Delete one activity event owned by the caller. */
export const deleteActivity = async function deleteActivity(id: string): Promise<void> {
  await apiClient.delete(`/activity/${id}`)
}

/** Delete every activity event owned by the caller. */
export const clearActivity = async function clearActivity(): Promise<void> {
  await apiClient.delete('/activity')
}
