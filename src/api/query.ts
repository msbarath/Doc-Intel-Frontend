import apiClient from '@/api/client'
import type { ApiAIStatus, ApiQueryResponse } from '@/api/types'

export interface AskParams {
  readonly question: string
  readonly documentIds?: readonly string[] | undefined
  readonly topK?: number | undefined
  readonly topN?: number | undefined
}

/** Ask a grounded question; answer carries citations or an honest refusal. */
export const askQuestion = async function askQuestion(
  params: AskParams,
): Promise<ApiQueryResponse> {
  const body: Record<string, unknown> = {
    question: params.question,
    top_k: params.topK ?? 8,
    top_n: params.topN ?? 4,
  }
  if (params.documentIds != null && params.documentIds.length > 0) {
    body['document_ids'] = [...params.documentIds]
  }
  return (await apiClient.post<ApiQueryResponse>('/query/ask', body)).data
}

/** AI readiness probe: which model/embeddings are live (no secrets). */
export const getAIStatus = async function getAIStatus(): Promise<ApiAIStatus> {
  return (await apiClient.get<ApiAIStatus>('/query/status')).data
}
