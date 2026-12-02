import apiClient from '@/api/client'
import type { ApiCompareResponse, ApiDiffResponse } from '@/api/types'

/** Aspect x document comparison table with cell citations. */
export const compareDocuments = async function compareDocuments(
  documentIds: readonly string[],
  maxCharsPerCell = 400,
): Promise<ApiCompareResponse> {
  return (
    await apiClient.post<ApiCompareResponse>('/compare/table', {
      document_ids: [...documentIds],
      max_chars_per_cell: maxCharsPerCell,
    })
  ).data
}

/** Clause-level diff between two document versions. */
export const diffDocuments = async function diffDocuments(
  oldDocumentId: string,
  newDocumentId: string,
): Promise<ApiDiffResponse> {
  return (
    await apiClient.post<ApiDiffResponse>('/compare/diff', {
      old_document_id: oldDocumentId,
      new_document_id: newDocumentId,
    })
  ).data
}
