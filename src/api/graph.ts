import apiClient from '@/api/client'
import type { ApiEntity, ApiNeighborhood, ApiRelation } from '@/api/types'

/** Enqueue graph extraction; resolves to the job id. */
export const extractGraph = async function extractGraph(
  documentId: string,
): Promise<string> {
  const body = (
    await apiClient.post<{ job_id: string }>('/graph/extract', {
      document_id: documentId,
    })
  ).data
  return body.job_id
}

export interface EntitySearchParams {
  readonly documentId?: string | undefined
  readonly query?: string | undefined
  readonly limit?: number | undefined
}

/** Search owned entities by name, most-mentioned first. */
export const searchEntities = async function searchEntities(
  params: EntitySearchParams = {},
): Promise<readonly ApiEntity[]> {
  const queryParams: Record<string, string | number> = {
    limit: params.limit ?? 50,
  }
  if (params.documentId != null) {
    queryParams['document_id'] = params.documentId
  }
  if (params.query != null && params.query.trim().length > 0) {
    queryParams['query'] = params.query.trim()
  }
  return (
    await apiClient.get<readonly ApiEntity[]>('/graph/entities', {
      params: queryParams,
    })
  ).data
}

/** List relationships, optionally touching one entity. */
export const listRelations = async function listRelations(
  documentId?: string,
  entityId?: string,
): Promise<readonly ApiRelation[]> {
  const queryParams: Record<string, string> = {}
  if (documentId != null) {
    queryParams['document_id'] = documentId
  }
  if (entityId != null) {
    queryParams['entity_id'] = entityId
  }
  return (
    await apiClient.get<readonly ApiRelation[]>('/graph/relations', {
      params: queryParams,
    })
  ).data
}

/** Depth-bounded subgraph for visualization. */
export const getNeighborhood = async function getNeighborhood(
  entityId: string,
  depth = 1,
): Promise<ApiNeighborhood> {
  return (
    await apiClient.get<ApiNeighborhood>('/graph/neighborhood', {
      params: { entity_id: entityId, depth },
    })
  ).data
}
