import apiClient from '@/api/client'
import type { ApiSynthesis } from '@/api/types'

/** Synthesize themes, approaches, limitations, and gaps over documents. */
export const synthesizeGaps = async function synthesizeGaps(
  documentIds: readonly string[],
  maxItemsPerSection = 5,
): Promise<ApiSynthesis> {
  return (
    await apiClient.post<ApiSynthesis>('/synthesis/research-gaps', {
      document_ids: [...documentIds],
      max_items_per_section: maxItemsPerSection,
    })
  ).data
}
