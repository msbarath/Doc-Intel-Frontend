import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import EmptyState from '@/components/ui/EmptyState'
import LabeledSelect from '@/components/ui/LabeledSelect'
import StatusMessage from '@/components/StatusMessage'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import GraphVisualization from '@/components/graph/GraphVisualization'
import { getErrorMessage } from '@/api/client'
import { extractGraph, getNeighborhood, listRelations, searchEntities } from '@/api/graph'
import { listDocuments } from '@/api/documents'
import type { ApiNeighborhood } from '@/api/types'
import { useUiStore } from '@/store/ui'
import { useHistoryStore } from '@/store/history'

/** Interactive knowledge-graph workspace: extract, search, filter, expand, inspect. */
const GraphPage = function GraphPage(): JSX.Element {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const notify = useUiStore((state) => state.notify)
  const recordHistory = useHistoryStore((state) => state.record)

  const [docScope, setDocScope] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [depth, setDepth] = useState(1)
  const [extractDoc, setExtractDoc] = useState<string>('')
  const [selectedEntity, setSelectedEntity] = useState<string | null>(null)
  const [neighborhood, setNeighborhood] = useState<ApiNeighborhood | null>(null)
  // Timestamp of the last extraction kickoff: entity results arrive via a
  // background job, so the list polls briefly instead of staying empty.
  const [lastExtractAt, setLastExtractAt] = useState<number | null>(null)
  const latestNeighborhoodRequest = useRef<string>('')

  const documentsQuery = useQuery({
    queryKey: ['documents', 'graph'],
    queryFn: () => listDocuments(100, 0),
    // Keep the scope list live while any document is still processing.
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      const active = items.some((doc) => ['uploaded', 'processing'].includes((doc.status ?? '').toLowerCase()))
      return active ? 5000 : false
    },
  })

  const readyDocs = useMemo(() => {
    return (documentsQuery.data?.items ?? []).filter(
      (doc) => (doc.status ?? '').toLowerCase() === 'ready',
    )
  }, [documentsQuery.data])

  const docNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const doc of documentsQuery.data?.items ?? []) {
      map.set(doc.id, doc.filename)
    }
    return map
  }, [documentsQuery.data])

  // Declared before entitiesQuery: its refetchInterval closure reads
  // extractMutation.isPending, and TanStack Query v5 evaluates that closure
  // synchronously during render (observer construction) — referencing a
  // later const would throw a TDZ ReferenceError and crash the page.
  const extractMutation = useMutation({
    mutationFn: (documentId: string) => extractGraph(documentId),
    onSuccess: (jobId, documentId) => {
      notify({ kind: 'success', title: 'Graph extraction started', detail: `Job ${jobId}` })
      recordHistory({
        kind: 'graph',
        title: `Graph extraction: ${docNames.get(documentId) ?? 'document'}`,
        detail: `Job ${jobId}`,
      })
      setLastExtractAt(Date.now())
      void queryClient.invalidateQueries({ queryKey: ['graph-entities'] })
      void queryClient.invalidateQueries({ queryKey: ['graph-relations'] })
      void queryClient.invalidateQueries({ queryKey: ['documents', 'graph'] })
    },
    onError: (err: unknown) => {
      notify({ kind: 'error', title: 'Extraction failed', detail: getErrorMessage(err) })
    },
  })

  const entitiesQuery = useQuery({
    queryKey: ['graph-entities', docScope, submittedSearch],
    queryFn: () =>
      searchEntities({
        documentId: docScope === 'all' ? undefined : docScope,
        query: submittedSearch.length > 0 ? submittedSearch : undefined,
        limit: 50,
      }),
    // Extraction finishes in the background: poll briefly after kickoff so
    // fresh entities appear without a manual refresh.
    refetchInterval: () => {
      if (extractMutation.isPending) return 3000
      if (lastExtractAt != null && Date.now() - lastExtractAt < 60000) return 5000
      return false
    },
  })

  const entityRows = useMemo(
    () => entitiesQuery.data ?? [],
    [entitiesQuery.data],
  )

  const entityTypes = useMemo(() => {
    const types = new Set<string>()
    for (const entity of entityRows) {
      if (typeof entity.entity_type === 'string') types.add(entity.entity_type)
    }
    return [...types].sort()
  }, [entityRows])

  const visibleEntities = useMemo(() => {
    return typeFilter === 'all' ? entityRows : entityRows.filter((e) => e.entity_type === typeFilter)
  }, [entityRows, typeFilter])

  const selectedMeta = useMemo(() => {
    return entityRows.find((e) => e.id === selectedEntity) ?? null
  }, [entityRows, selectedEntity])

  const relationsQuery = useQuery({
    queryKey: ['graph-relations', selectedEntity],
    queryFn: () => listRelations(undefined, selectedEntity ?? undefined),
    enabled: selectedEntity != null,
  })

  // All relations for the current document scope, used in the right panel
  // so the user sees the full graph without needing to click entities.
  const allRelationsQuery = useQuery({
    queryKey: ['graph-relations-all', docScope, lastExtractAt],
    queryFn: () =>
      listRelations(docScope === 'all' ? undefined : docScope, undefined),
    refetchInterval: () => {
      if (extractMutation.isPending) return 3000
      if (lastExtractAt != null && Date.now() - lastExtractAt < 60000) return 5000
      return false
    },
  })

  const neighborhoodMutation = useMutation({
    mutationFn: (payload: { entityId: string; depth: number; requestId: string }) =>
      getNeighborhood(payload.entityId, payload.depth).then((response) => ({
        response,
        requestId: payload.requestId,
      })),
    onSuccess: ({ response, requestId }) => {
      // Ignore stale responses from rapid clicks; only latest request wins.
      if (requestId === latestNeighborhoodRequest.current) {
        setNeighborhood(response)
      }
    },
    onError: (err: unknown) => {
      notify({ kind: 'error', title: 'Could not load neighborhood', detail: getErrorMessage(err) })
    },
  })

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setSubmittedSearch(search.trim())
  }

  const selectEntity = (entityId: string): void => {
    focusEntity(entityId)
  }

  const resetAll = (): void => {
    setSearch('')
    setSubmittedSearch('')
    setTypeFilter('all')
    setDepth(1)
    setSelectedEntity(null)
    setNeighborhood(null)
    setDocScope('all')
  }

  const focusEntity = (entityId: string): void => {
    const requestId = `${entityId}::${Date.now()}::${Math.random().toString(36).slice(2)}`
    latestNeighborhoodRequest.current = requestId
    setSelectedEntity(entityId)
    setNeighborhood(null)
    neighborhoodMutation.mutate({ entityId, depth, requestId })
  }

  const mentionById = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of entityRows) map.set(e.id, e.mention_count)
    return map
  }, [entityRows])

  const visNodes = useMemo(
    () =>
      (neighborhood?.nodes ?? []).map((n) => ({
        id: n.id,
        label: n.name ?? 'node',
        title: `${n.name ?? 'node'}${n.entity_type != null ? ` · ${n.entity_type}` : ''}${
          mentionById.get(n.id) != null ? ` · ${mentionById.get(n.id)} mentions` : ''
        }`,
        value: mentionById.get(n.id) ?? 1,
        group: n.entity_type ?? 'other',
        seed: n.id === selectedEntity,
      })),
    [neighborhood, mentionById, selectedEntity],
  )

  const visEdges = useMemo(
    () =>
      (neighborhood?.edges ?? []).map((e) => ({
        from: e.source,
        to: e.target,
        label: e.relation,
        title: e.relation,
      })),
    [neighborhood],
  )

  return (
    <Page>
      <PageHeader
        title="Knowledge Graph"
        description="Extract entities and relations from your documents, then explore them by depth."
        actions={
          <Button variant="default" size="sm" onClick={resetAll}>
            Reset view
          </Button>
        }
      />
      {/* Extraction bar */}
      <Card>
        <CardHeader>
          <p className="eyebrow">Step 1 · Build</p>
          <CardTitle className="text-base">Build knowledge graph</CardTitle>
          <p className="text-sm leading-6 text-neutral-500">
            Choose a processed document to extract entities and relations. Extraction runs as a background job.
          </p>
        </CardHeader>
        <CardContent>
          {documentsQuery.isPending && <SkeletonBlock />}
          {documentsQuery.isError && (
            <StatusMessage
              kind="error"
              title="Could not load documents"
              detail={getErrorMessage(documentsQuery.error)}
              actionLabel="Retry"
              onAction={() => {
                void queryClient.invalidateQueries({ queryKey: ['documents', 'graph'] })
              }}
            />
          )}
          {documentsQuery.isSuccess && (
            <div className="flex flex-col gap-5">
              <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <LabeledSelect
                  id="graph-extract-doc"
                  label="Source document"
                  value={extractDoc}
                  onChange={(event) => {
                    setExtractDoc(event.target.value)
                  }}
                  hint={
                    readyDocs.length > 0
                      ? `${readyDocs.length} ready document${readyDocs.length === 1 ? '' : 's'} available.`
                      : undefined
                  }
                >
                  <option value="">Select a ready document…</option>
                  {readyDocs.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.filename}
                    </option>
                  ))}
                </LabeledSelect>
                <Button
                  variant="primary"
                  size="md"
                  className="w-full sm:w-auto sm:px-7"
                  loading={extractMutation.isPending}
                  disabled={extractDoc.length === 0}
                  onClick={() => {
                    if (extractDoc.length > 0) extractMutation.mutate(extractDoc)
                  }}
                >
                  {extractMutation.isPending ? 'Extracting…' : 'Extract graph'}
                </Button>
              </div>
              {readyDocs.length === 0 && (
                <StatusMessage
                  kind="empty"
                  title="No ready documents yet"
                  detail="Process a document first — only ready documents can be extracted."
                  actionLabel="Open documents"
                  onAction={() => {
                    void navigate('/documents')
                  }}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>
      {/* Scope + search */}
      <Card>
        <CardHeader>
          <p className="eyebrow">Step 2 · Explore</p>
          <CardTitle className="text-base">Search &amp; filter entities</CardTitle>
          <p className="text-sm leading-6 text-neutral-500">
            Scope to a document, search by name, filter by type, and choose neighborhood depth.
          </p>
        </CardHeader>
        <CardContent>
          {documentsQuery.isError && (
            <div className="mb-4">
              <StatusMessage
                kind="error"
                title="Could not load documents"
                detail={getErrorMessage(documentsQuery.error)}
                actionLabel="Retry"
                onAction={() => {
                  void queryClient.invalidateQueries({ queryKey: ['documents', 'graph'] })
                }}
              />
            </div>
          )}
          <form onSubmit={handleSearch} className="flex flex-col gap-4">
            <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[220px_minmax(0,1fr)_180px_140px_auto]">
              <LabeledSelect
                id="graph-scope-doc"
                label="Document scope"
                value={docScope}
                onChange={(event) => {
                  setDocScope(event.target.value)
                  setSelectedEntity(null)
                  setNeighborhood(null)
                }}
              >
                <option value="all">All documents</option>
                {readyDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename}
                  </option>
                ))}
              </LabeledSelect>
              <div className="field-stack min-w-0">
                <label htmlFor="graph-entity-search" className="field-label">
                  Entity name
                </label>
                <input
                  id="graph-entity-search"
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                  }}
                  placeholder="Search entities…"
                  className="input-elegant"
                />
              </div>
              <LabeledSelect
                id="graph-type-filter"
                label="Entity type"
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value)
                }}
              >
                <option value="all">All types</option>
                {entityTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </LabeledSelect>
              <LabeledSelect
                id="graph-depth"
                label="Depth"
                value={String(depth)}
                onChange={(event) => {
                  const next = Number(event.target.value) || 1
                  setDepth(next)
                  if (selectedEntity != null) {
                    const requestId = `${selectedEntity}::${Date.now()}::${Math.random().toString(36).slice(2)}`
                    latestNeighborhoodRequest.current = requestId
                    setNeighborhood(null)
                    neighborhoodMutation.mutate({ entityId: selectedEntity, depth: next, requestId })
                  }
                }}
              >
                <option value="1">Depth 1</option>
                <option value="2">Depth 2</option>
                <option value="3">Depth 3</option>
              </LabeledSelect>
              <div className="field-stack">
                <span aria-hidden="true" className="field-label hidden xl:block">&nbsp;</span>
                <Button type="submit" variant="primary" disabled={entitiesQuery.isPending} className="w-full xl:w-auto">
                  {entitiesQuery.isPending ? 'Searching…' : 'Search'}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* Entities */}
        <Card>
          <CardHeader>
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Entities ({visibleEntities.length})</CardTitle>
              <p className="text-xs font-medium text-neutral-400">
                {entitiesQuery.isFetching && entitiesQuery.data != null ? 'Updating…' : 'Click to visualize neighbors'}
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {entitiesQuery.isPending && entitiesQuery.data == null && <SkeletonBlock />}
            {entitiesQuery.isError && (
              <StatusMessage kind="error" title="Search failed" detail={getErrorMessage(entitiesQuery.error)} />
            )}
            {entitiesQuery.isSuccess && visibleEntities.length === 0 && (
              <EmptyState
                title={typeFilter !== 'all' || submittedSearch.trim().length > 0 ? 'No matching entities' : 'No entities yet'}
                detail={
                  typeFilter !== 'all' || submittedSearch.trim().length > 0
                    ? 'Try clearing the type filter or search term.'
                    : readyDocs.length > 0
                      ? 'Pick a ready document above and click "Extract graph" — entities and relations appear here within seconds.'
                      : 'Process a document first (Documents page → Process), then return here to extract its knowledge graph.'
                }
              />
            )}
            <ul className="flex max-h-[480px] flex-col gap-2 overflow-auto pr-1">
              {visibleEntities.map((entity) => (
                <li key={entity.id}>
                  <button
                    type="button"
                    onClick={() => {
                      selectEntity(entity.id)
                    }}
                    className={`w-full rounded-xl border px-4 py-3 text-left transition-all duration-150 hover:shadow-sm ${
                      entity.id === selectedEntity
                        ? 'border-indigo-500 bg-indigo-50/70 shadow-sm'
                        : 'border-neutral-200/90 bg-white hover:border-neutral-300 hover:bg-neutral-50/60'
                    }`}
                  >
                    <span className="block text-sm font-semibold tracking-tight text-neutral-900">{entity.name ?? ''}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-5">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${
                        entity.id === selectedEntity ? 'bg-indigo-100 text-indigo-700' : 'bg-neutral-100 text-neutral-600'
                      }`}>{entity.entity_type}</span>
                      <span className="text-neutral-500">{entity.mention_count} mention{entity.mention_count === 1 ? '' : 's'}</span>
                      {entity.page_number != null && <span className="text-neutral-400">p.{entity.page_number}</span>}
                      <span className="truncate text-neutral-400">{docNames.get(entity.document_id) ?? 'document'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          {/* All relations in the current scope */}
          <Card>
            <CardHeader>
              <div className="flex items-baseline justify-between gap-3">
                <CardTitle>
                  Relations ({(allRelationsQuery.data ?? []).length})
                </CardTitle>
                <p className="text-xs font-medium text-neutral-400">
                  {allRelationsQuery.isFetching && allRelationsQuery.data != null
                    ? 'Updating…'
                    : 'Click a row to focus the endpoint'}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              {allRelationsQuery.isPending && allRelationsQuery.data == null && <SkeletonBlock />}
              {allRelationsQuery.isError && (
                <StatusMessage kind="error" title="Could not load relations" detail={getErrorMessage(allRelationsQuery.error)} />
              )}
              {allRelationsQuery.isSuccess && (allRelationsQuery.data ?? []).length === 0 && (
                <EmptyState
                  title="No relations yet"
                  detail="Graph extraction produces directed facts between entities. After a document is processed, its relations appear here automatically."
                />
              )}
              {allRelationsQuery.isSuccess && (allRelationsQuery.data ?? []).length > 0 && (
                <ul className="flex max-h-[360px] flex-col gap-2 overflow-auto pr-1">
                  {(allRelationsQuery.data ?? []).map((rel) => (
                    <li key={rel.id}>
                      <button
                        type="button"
                        onClick={() => {
                          focusEntity(rel.source_entity_id)
                        }}
                        className="w-full rounded-xl border border-neutral-200/90 bg-white px-4 py-3 text-left transition-all hover:border-neutral-300 hover:bg-neutral-50/60 hover:shadow-sm"
                      >
                        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-neutral-900">
                          <span className="font-semibold">{rel.source_name}</span>
                          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-600">
                            {rel.relation}
                          </span>
                          <span className="font-semibold">{rel.target_name}</span>
                        </p>
                        {(rel.evidence ?? '').length > 0 && (
                          <p className="mt-1.5 text-[13px] italic leading-5 text-neutral-500">{rel.evidence}</p>
                        )}
                        <p className="mt-1 text-[11px] font-medium text-neutral-400">
                          {docNames.get(rel.document_id) ?? 'document'}
                          {rel.page_number != null ? ` · p.${rel.page_number}` : ''}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {/* Visualization */}
          <Card>
            <CardHeader>
              <div className="flex items-baseline justify-between gap-3">
                <CardTitle>Neighborhood (depth {depth})</CardTitle>
                <p className="text-xs font-medium text-neutral-400">
                  Physics layout from live relations · exportable PNG
                </p>
              </div>
            </CardHeader>
            <CardContent>
              {neighborhoodMutation.isPending && <StatusMessage kind="loading" title="Loading neighborhood…" />}
              {neighborhoodMutation.isError && !neighborhoodMutation.isPending && (
                <StatusMessage
                  kind="error"
                  title="Could not load neighborhood"
                  detail={getErrorMessage(neighborhoodMutation.error)}
                />
              )}
              {neighborhood == null && !neighborhoodMutation.isPending && !neighborhoodMutation.isError && (
                <StatusMessage kind="empty" title="No entity selected" detail="Pick an entity to visualize its neighborhood. Click any node to expand it." />
              )}
              {neighborhood != null && (
                <GraphVisualization
                  nodes={visNodes}
                  edges={visEdges}
                  height={440}
                  onSelectNode={(id) => {
                    focusEntity(id)
                  }}
                />
              )}
            </CardContent>
          </Card>
          {/* Node details */}
          <Card>
            <CardHeader>
              <CardTitle>Node details</CardTitle>
              <p className="text-sm leading-6 text-neutral-500">Details, relationships, and source documents appear here.</p>
            </CardHeader>
            <CardContent>
              {selectedMeta == null && <StatusMessage kind="empty" title="Select an entity" detail="Choose an entity from the list to inspect it." />}
              {selectedMeta != null && (
                <div className="flex flex-col gap-4">
                  <div className="rounded-2xl border border-neutral-200/80 bg-gradient-to-br from-neutral-50 to-indigo-50/30 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-600">
                        {(selectedMeta.name ?? '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold tracking-tight text-neutral-900">{selectedMeta.name ?? ''}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-neutral-500">
                          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-600">
                            {selectedMeta.entity_type}
                          </span>
                          <span>{selectedMeta.mention_count} mention{selectedMeta.mention_count === 1 ? '' : 's'}</span>
                          {selectedMeta.page_number != null && <span>p.{selectedMeta.page_number}</span>}
                        </div>
                        <Link to={`/documents/${selectedMeta.document_id}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">
                          Open source document: {docNames.get(selectedMeta.document_id) ?? 'document'} →
                        </Link>
                      </div>
                    </div>
                  </div>
                  {relationsQuery.isPending && <StatusMessage kind="loading" title="Loading relations…" />}
                  {relationsQuery.isError && (
                    <StatusMessage kind="error" title="Could not load relations" detail={getErrorMessage(relationsQuery.error)} />
                  )}
                  {relationsQuery.isSuccess && (relationsQuery.data ?? []).length === 0 && (
                    <StatusMessage kind="empty" title="No relations" detail="This entity has no stored relationships yet." />
                  )}
                  <ul className="flex flex-col gap-2 text-sm text-neutral-700">
                    {(relationsQuery.data ?? []).map((rel) => (
                      <li key={rel.id} className="rounded-xl border border-neutral-200/90 bg-white p-3.5 transition-all hover:border-neutral-300 hover:shadow-sm">
                        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          <span className="font-semibold text-neutral-900">{rel.source_name}</span>
                          <span className="inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-600">{rel.relation}</span>
                          <span className="font-semibold text-neutral-900">{rel.target_name}</span>
                        </p>
                        {(rel.evidence ?? '').length > 0 && (
                          <p className="mt-1.5 text-[13px] italic leading-5 text-neutral-500">{rel.evidence}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Page>
  )
}

export default GraphPage
