import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@/components/primitives/Button'
import Badge from '@/components/primitives/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import Tabs from '@/components/ui/Tabs'
import StatusMessage from '@/components/StatusMessage'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import EmptyState from '@/components/ui/EmptyState'
import { getErrorMessage } from '@/api/client'
import { deleteDocument, getDocument, getDocumentStatus, listChunks, processDocument } from '@/api/documents'
import { extractGraph, listRelations, searchEntities } from '@/api/graph'
import { useUiStore } from '@/store/ui'
import type { ApiChunk } from '@/api/types'

const CHUNK_PAGE = 20

const formatBytes = function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const formatDate = function formatDate(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

type Tab = 'overview' | 'content' | 'chunks' | 'entities' | 'relations'

/** Highlight `term` occurrences inside text with <mark>. Null-safe: renders empty, never throws. */
const highlight = function highlight(text: string | null | undefined, term: string): JSX.Element {
  const source = text ?? ''
  const needle = term.trim()
  if (needle.length < 2) return <>{source}</>
  const lower = source.toLowerCase()
  const query = needle.toLowerCase()
  const out: JSX.Element[] = []
  let cursor = 0
  let key = 0
  for (;;) {
    const at = lower.indexOf(query, cursor)
    if (at < 0) break
    if (at > cursor) out.push(<span key={key++}>{source.slice(cursor, at)}</span>)
    out.push(
      <mark key={key++} className="rounded bg-amber-200 px-0.5 text-inherit">
        {source.slice(at, at + query.length)}
      </mark>,
    )
    cursor = at + query.length
  }
  out.push(<span key={key}>{source.slice(cursor)}</span>)
  return <>{out}</>
}

/** Per-document workspace: metadata, processing, chunks, entities, relations. */
const DocumentDetailsPage = function DocumentDetailsPage(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const documentId = id ?? ''
  const queryClient = useQueryClient()
  const notify = useUiStore((state) => state.notify)
  const confirm = useUiStore((state) => state.confirm)
  const [tab, setTab] = useState<Tab>('overview')
  const [chunkOffset, setChunkOffset] = useState(0)
  const [entityQuery, setEntityQuery] = useState('')
  const [debouncedEntityQuery, setDebouncedEntityQuery] = useState('')
  const [contentSearch, setContentSearch] = useState('')
  const [busyProcess, setBusyProcess] = useState(false)
  const [busyGraph, setBusyGraph] = useState(false)
  const [busyDelete, setBusyDelete] = useState(false)
  const targetChunkId = searchParams.get('chunk')
  // Tracks which deep-link target was already located (or declared missing)
  // so the forward scan below runs once per ?chunk= value.
  const locatedChunkRef = useRef<string | null>(null)

  // Reset pagination/search when switching documents or tabs.
  useEffect(() => {
    setChunkOffset(0)
    setEntityQuery('')
    setDebouncedEntityQuery('')
    setContentSearch('')
    locatedChunkRef.current = null
  }, [documentId])

  useEffect(() => {
    if (tab === 'chunks' || tab === 'content') {
      setChunkOffset(0)
    }
    if (tab === 'entities') {
      setEntityQuery('')
      setDebouncedEntityQuery('')
    }
  }, [tab])

  // Debounce entity search to avoid flooding /graph/entities on keystrokes.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedEntityQuery(entityQuery)
    }, 350)
    return () => {
      window.clearTimeout(timer)
    }
  }, [entityQuery])

  const documentQuery = useQuery({
    queryKey: ['document', documentId],
    queryFn: () => getDocument(documentId),
    enabled: documentId.length > 0,
  })

  const statusQuery = useQuery({
    queryKey: ['document-status', documentId],
    queryFn: () => getDocumentStatus(documentId),
    enabled: documentId.length > 0,
    refetchInterval: (query) => {
      const status = (query.state.data?.status ?? '').toLowerCase()
      return status === 'processing' || status === 'uploaded' ? 3000 : false
    },
  })

  const chunksQuery = useQuery({
    queryKey: ['document-chunks', documentId, chunkOffset],
    queryFn: () => listChunks(documentId, CHUNK_PAGE, chunkOffset),
    enabled: documentId.length > 0 && (tab === 'chunks' || tab === 'content'),
  })

  const entitiesQuery = useQuery({
    queryKey: ['document-entities', documentId, debouncedEntityQuery],
    queryFn: () => searchEntities({ documentId, query: debouncedEntityQuery, limit: 50 }),
    enabled: documentId.length > 0 && tab === 'entities',
  })

  const relationsQuery = useQuery({
    queryKey: ['document-relations', documentId],
    queryFn: () => listRelations(documentId),
    enabled: documentId.length > 0 && tab === 'relations',
  })

  // When processing finishes, pull fresh chunks: without this the
  // Content/Chunks tabs keep showing "No content yet" forever despite the
  // status poll flipping to ready.
  const statusValue = statusQuery.data?.status ?? null
  useEffect(() => {
    if (statusValue === 'ready') {
      void queryClient.invalidateQueries({ queryKey: ['document-chunks', documentId] })
    }
  }, [statusValue, documentId, queryClient])

  const refreshAll = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['document', documentId] })
    void queryClient.invalidateQueries({ queryKey: ['document-status', documentId] })
    void queryClient.invalidateQueries({ queryKey: ['document-chunks', documentId] })
    void queryClient.invalidateQueries({ queryKey: ['document-entities', documentId] })
    void queryClient.invalidateQueries({ queryKey: ['document-relations', documentId] })
  }

  const runAction = (
    action: (docId: string) => Promise<string>,
    verb: string,
    setBusy: (busy: boolean) => void,
  ): void => {
    setBusy(true)
    void action(documentId)
      .then((jobId) => {
        notify({ kind: 'success', title: `${verb} started`, detail: `Job ${jobId}` })
        refreshAll()
      })
      .catch((err: unknown) => {
        notify({ kind: 'error', title: `${verb} failed`, detail: getErrorMessage(err) })
      })
      .finally(() => {
        setBusy(false)
      })
  }

  const handleDelete = (): void => {
    if (documentId.length === 0) return
    const filename = doc?.filename ?? 'this document'
    void confirm({
      title: `Delete "${filename}"?`,
      detail:
        'This permanently removes the document, its chunks, knowledge graph, ' +
        'and stored file. This action cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'destructive',
    })
      .then((confirmed) => {
        if (!confirmed) return
        setBusyDelete(true)
        deleteDocument(documentId)
          .then(() => {
            notify({ kind: 'success', title: 'Document deleted.' })
            void queryClient.invalidateQueries({ queryKey: ['documents'] })
            void navigate('/documents')
          })
          .catch((err: unknown) => {
            notify({ kind: 'error', title: 'Delete failed', detail: getErrorMessage(err) })
          })
          .finally(() => {
            setBusyDelete(false)
          })
      })
      .catch(() => {
        notify({ kind: 'error', title: 'Could not delete', detail: 'Please try again.' })
      })
  }

  // Deep-link from citations (?chunk=): jump to the chunk in Content view.
  useEffect(() => {
    if (targetChunkId != null && documentId.length > 0) {
      setTab('content')
    }
  }, [targetChunkId, documentId])

  // Locate the cited chunk even when it sits beyond the initially loaded
  // chunk page: scroll when present, otherwise scan forward through server
  // pages (bounded) and jump the pager to the holding page.
  useEffect(() => {
    if (tab !== 'content' || targetChunkId == null || !chunksQuery.isSuccess) return
    if (locatedChunkRef.current === targetChunkId) return
    const node = document.getElementById(`chunk-${targetChunkId}`)
    if (node != null) {
      locatedChunkRef.current = targetChunkId
      node.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    let cancelled = false
    const total = chunksQuery.data?.total ?? 0
    const scan = async (): Promise<void> => {
      const startPage = Math.floor(chunkOffset / CHUNK_PAGE) + 1
      const lastPage = Math.min(Math.ceil(total / CHUNK_PAGE), startPage + 25)
      for (let pageIndex = startPage; pageIndex < lastPage; pageIndex++) {
        if (cancelled) return
        try {
          const pageData = await listChunks(documentId, CHUNK_PAGE, pageIndex * CHUNK_PAGE)
          if (cancelled) return
          if (pageData.items.some((chunk) => chunk.id === targetChunkId)) {
            setChunkOffset(pageIndex * CHUNK_PAGE)
            return
          }
        } catch {
          return
        }
      }
      // Not found within bounds: stop retrying this target.
      locatedChunkRef.current = targetChunkId
    }
    void scan()
    return () => {
      cancelled = true
    }
  }, [tab, targetChunkId, chunksQuery.isSuccess, chunksQuery.data, chunkOffset, documentId])

  const clearChunkParam = (): void => {
    locatedChunkRef.current = null
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('chunk')
        return next
      },
      { replace: true },
    )
  }

  const groupedContent = useMemo(() => {
    const items: readonly ApiChunk[] = chunksQuery.data?.items ?? []
    const term = contentSearch.trim().toLowerCase()
    const filtered =
      term.length < 2 ? items : items.filter((c) => (c.text ?? '').toLowerCase().includes(term))
    const groups = new Map<number | null, ApiChunk[]>()
    for (const chunk of filtered) {
      const list = groups.get(chunk.page_number) ?? []
      list.push(chunk)
      groups.set(chunk.page_number, list)
    }
    return [...groups.entries()].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0))
  }, [chunksQuery.data, contentSearch])

  if (documentId.length === 0) {
    return (
      <Page>
        <StatusMessage kind="error" title="Missing document id" detail="Open a document from the library." />
      </Page>
    )
  }

  const doc = documentQuery.data
  const status = statusQuery.data?.status ?? doc?.status ?? '—'
  const chunkCount = statusQuery.data?.chunk_count ?? 0

  return (
    <Page>
      <PageHeader
        title={doc?.filename ?? 'Document'}
        description={doc != null ? `${formatBytes(doc.size_bytes)} · uploaded ${formatDate(doc.created_at)}` : undefined}
        crumbs={[
          { label: 'Documents', to: '/documents' },
          { label: doc?.filename ?? 'Details' },
        ]}
        actions={
          <>
            <Button variant="default" size="sm" onClick={refreshAll}>
              Refresh
            </Button>
            <Button
              variant="default"
              size="sm"
              loading={busyProcess}
              disabled={documentQuery.isError || documentQuery.isPending}
              onClick={() => runAction(processDocument, 'Processing', setBusyProcess)}
            >
              {status.toLowerCase() === 'failed' ? 'Retry processing' : 'Reprocess'}
            </Button>
            <Button
              variant="default"
              size="sm"
              loading={busyGraph}
              disabled={documentQuery.isError || documentQuery.isPending}
              onClick={() => runAction(extractGraph, 'Graph extraction', setBusyGraph)}
            >
              Extract graph
            </Button>
            <Button
              variant="destructive"
              size="sm"
              loading={busyDelete}
              disabled={documentQuery.isError || documentQuery.isPending}
              onClick={handleDelete}
            >
              Delete
            </Button>
          </>
        }
      />
      {statusQuery.isPending && (
        <p className="rounded-xl border border-neutral-200/60 bg-neutral-50 px-4 py-2.5 text-[13px] text-neutral-500" role="status">
          Checking processing status…
        </p>
      )}
      {statusQuery.isError && (
        <div>
          <StatusMessage
            kind="error"
            title="Could not refresh status"
            detail={getErrorMessage(statusQuery.error)}
            actionLabel="Retry"
            onAction={() => {
              void queryClient.invalidateQueries({ queryKey: ['document-status', documentId] })
            }}
          />
        </div>
      )}
      {documentQuery.isPending && <SkeletonBlock />}
      {documentQuery.isError && (
        <StatusMessage kind="error" title="Could not load document" detail={getErrorMessage(documentQuery.error)} />
      )}
      {documentQuery.isSuccess && (
        <>
          <Tabs
            label="Document sections"
            active={tab}
            onChange={(id) => {
              setTab(id as Tab)
            }}
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'content', label: 'Content' },
              { id: 'chunks', label: 'Chunks', count: chunkCount },
              {
                id: 'entities',
                label: 'Entities',
                count: entitiesQuery.data != null ? entitiesQuery.data.length : undefined,
              },
              {
                id: 'relations',
                label: 'Relations',
                count: relationsQuery.data != null ? relationsQuery.data.length : undefined,
              },
            ]}
          />
          <div className="mt-5" role="tabpanel" aria-label={`${tab} panel`}>
          {tab === 'overview' && doc != null && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Overview</CardTitle>
                <p className="text-[13px] leading-5 text-neutral-500">File metadata and processing state.</p>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">Filename</dt>
                    <dd className="mt-1 break-words font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">{doc.filename}</dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">Content type</dt>
                    <dd className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">{doc.content_type}</dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">File size</dt>
                    <dd className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">{formatBytes(doc.size_bytes)}</dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">Uploaded</dt>
                    <dd className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">{formatDate(doc.created_at)}</dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">Status</dt>
                    <dd className="mt-1 flex items-center gap-2">
                      <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                        status.toLowerCase() === 'ready' ? 'bg-emerald-500' :
                        status.toLowerCase() === 'failed' ? 'bg-red-500' :
                        status.toLowerCase() === 'processing' || status.toLowerCase() === 'uploaded' ? 'bg-amber-500 animate-pulse' :
                        'bg-neutral-400'
                      }`} />
                      <span className="font-semibold capitalize text-neutral-900 dark:text-neutral-100">{status}</span>
                    </dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">Chunks</dt>
                    <dd className="mt-1 font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">{chunkCount}</dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 sm:col-span-2 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">SHA-256</dt>
                    <dd className="mt-1 break-all font-mono text-xs text-neutral-700 dark:text-neutral-300">{doc.sha256}</dd>
                  </div>
                  <div className="rounded-xl border border-neutral-200/60 bg-neutral-50/70 px-4 py-3 sm:col-span-2 dark:border-neutral-700/60 dark:bg-neutral-800/40">
                    <dt className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">Document ID</dt>
                    <dd className="mt-1 break-all font-mono text-xs text-neutral-700 dark:text-neutral-300">{doc.id}</dd>
                  </div>
                </dl>
                {status.toLowerCase() === 'failed' && (
                  <div className="mt-5">
                    <StatusMessage kind="error" title="Processing failed" detail="The backend could not extract this document. You can retry processing or upload a different file." />
                  </div>
                )}
                {(status.toLowerCase() === 'processing' || status.toLowerCase() === 'uploaded') && (
                  <div className="mt-5">
                    <StatusMessage kind="loading" title="Processing…" detail="Chunks and entities appear automatically once the job finishes. This view refreshes every few seconds." />
                  </div>
                )}
              </CardContent>
            </Card>
          )}
          {tab === 'content' && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                      <CardTitle className="text-base">Content</CardTitle>
                      <p className="mt-0.5 text-[13px] text-neutral-500">Extracted text grouped by page (paged view).</p>
                  </div>
                  {targetChunkId != null && (
                    <Button size="sm" variant="ghost" onClick={clearChunkParam}>
                      Clear evidence highlight
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="field-stack mb-5 max-w-md">
                  <label htmlFor="doc-content-search" className="field-label">
                    Search loaded chunks
                  </label>
                  <input
                    id="doc-content-search"
                    type="search"
                    value={contentSearch}
                    placeholder="Search loaded chunks… (2+ characters)"
                    onChange={(event) => {
                      setContentSearch(event.target.value)
                    }}
                    className="input-elegant"
                  />
                </div>
                {chunksQuery.isPending && <SkeletonBlock />}
                {chunksQuery.isError && (
                  <StatusMessage kind="error" title="Could not load content" detail={getErrorMessage(chunksQuery.error)} />
                )}
                {chunksQuery.isSuccess && groupedContent.length === 0 && (
                  <EmptyState
                    title={contentSearch.trim().length >= 2 ? 'No matches' : 'No content yet'}
                    detail={
                      contentSearch.trim().length >= 2
                        ? 'Try a different search term.'
                        : 'Process the document first — extracted text appears here grouped by page.'
                    }
                  />
                )}
                {chunksQuery.isSuccess &&
                  groupedContent.map(([page, chunks]) => (
                    <section key={page ?? 'unknown'} aria-label={page == null ? 'Unknown page' : `Page ${page}`} className="mb-6 last:mb-0">
                      <h4 className="mb-3 border-b border-neutral-200/80 pb-2 text-[13px] font-bold uppercase tracking-[0.06em] text-neutral-500">
                        {page == null ? 'Page —' : `Page ${page}`}
                      </h4>
                      <div className="flex flex-col gap-3.5">
                        {chunks.map((chunk) => {
                          const highlighted = targetChunkId === chunk.id
                          return (
                            <article
                              key={chunk.id}
                              id={`chunk-${chunk.id}`}
                              className={
                                'scroll-mt-24 rounded-2xl border p-4 transition-all ' +
                                (highlighted
                                  ? 'border-indigo-500 bg-indigo-50/60 shadow-glow ring-1 ring-indigo-300'
                                  : 'border-neutral-200/90 bg-white hover:border-neutral-300 hover:bg-neutral-50/40')
                              }
                            >
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 font-semibold text-neutral-600">
                                  #{chunk.chunk_index}
                                </span>
                                {chunk.section != null && (
                                  <span className="truncate text-neutral-500">{chunk.section}</span>
                                )}
                                <span className="ml-auto inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-600">
                                  {chunk.token_count} tok
                                </span>
                              </div>
                              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-neutral-800">
                                {highlight(chunk.text, contentSearch)}
                              </p>
                            </article>
                          )
                        })}
                      </div>
                    </section>
                  ))}
              </CardContent>
            </Card>
          )}
          {tab === 'chunks' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Extracted chunks</CardTitle>
                <p className="text-[13px] leading-5 text-neutral-500">Text split into indexed chunks with page metadata.</p>
              </CardHeader>
              <CardContent>
                {chunksQuery.isPending && <SkeletonBlock />}
                {chunksQuery.isError && <StatusMessage kind="error" title="Could not load chunks" detail={getErrorMessage(chunksQuery.error)} />}
                {chunksQuery.isSuccess && chunksQuery.data.items.length === 0 && (
                  <EmptyState title="No chunks yet" detail="Process the document first — text is split into indexed chunks with page and section metadata." />
                )}
                {chunksQuery.isSuccess && chunksQuery.data.items.length > 0 && (
                  <>
                    <ol className="flex flex-col gap-2.5">
                      {chunksQuery.data.items.map((chunk) => (
                        <li key={chunk.id} className="rounded-2xl border border-neutral-200/90 bg-white p-4 transition-colors hover:border-neutral-300 hover:bg-neutral-50/40">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 font-semibold text-neutral-600">
                              #{chunk.chunk_index}
                            </span>
                            <span className="text-neutral-400">
                              page {chunk.page_number ?? '—'}
                              {chunk.section != null ? ` · ${chunk.section}` : ''}
                            </span>
                            <span className="ml-auto inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-600">
                              {chunk.token_count} tok
                            </span>
                          </div>
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-neutral-800">{chunk.text ?? ''}</p>
                        </li>
                      ))}
                    </ol>
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
                      <Button size="sm" variant="ghost" disabled={chunkOffset === 0} onClick={() => setChunkOffset(Math.max(0, chunkOffset - CHUNK_PAGE))}>
                        Previous
                      </Button>
                      <span className="text-[13px] font-medium text-neutral-500">
                        {chunkOffset + 1}–{chunkOffset + chunksQuery.data.items.length} of {chunksQuery.data.total}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={chunkOffset + CHUNK_PAGE >= chunksQuery.data.total}
                        onClick={() => setChunkOffset(chunkOffset + CHUNK_PAGE)}
                      >
                        Next
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
          {tab === 'entities' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Extracted entities</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="field-stack mb-5 max-w-md">
                  <label htmlFor="doc-entity-search" className="field-label">
                    Search entities
                  </label>
                  <input
                    id="doc-entity-search"
                    type="search"
                    value={entityQuery}
                    placeholder="Search entities…"
                    onChange={(event) => {
                      setEntityQuery(event.target.value)
                    }}
                    className="input-elegant"
                  />
                </div>
                {entitiesQuery.isPending && <SkeletonBlock />}
                {entitiesQuery.isError && <StatusMessage kind="error" title="Could not load entities" detail={getErrorMessage(entitiesQuery.error)} />}
                {entitiesQuery.isSuccess && entitiesQuery.data.length === 0 && (
                  <EmptyState title="No entities yet" detail="Run graph extraction on this document, then entities with mention counts appear here." />
                )}
                {entitiesQuery.isSuccess && entitiesQuery.data.length > 0 && (
                  <ul className="divide-y divide-neutral-100">
                    {entitiesQuery.data.map((entity) => (
                      <li key={entity.id} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold tracking-tight text-neutral-900">{entity.name}</p>
                          <p className="mt-0.5 text-[13px] text-neutral-500">
                            page {entity.page_number ?? '—'} ·{' '}
                            <span className="tabular-nums">{entity.mention_count}</span>{' '}
                            mention{entity.mention_count === 1 ? '' : 's'}
                          </p>
                        </div>
                        <Badge variant="default" className="shrink-0">
                          {entity.entity_type}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
          {tab === 'relations' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Relationships</CardTitle>
                <p className="text-[13px] leading-5 text-neutral-500">Typed relationships with evidence quotes.</p>
              </CardHeader>
              <CardContent>
                {relationsQuery.isPending && <SkeletonBlock />}
                {relationsQuery.isError && <StatusMessage kind="error" title="Could not load relationships" detail={getErrorMessage(relationsQuery.error)} />}
                {relationsQuery.isSuccess && relationsQuery.data.length === 0 && (
                  <EmptyState title="No relationships yet" detail="Graph extraction derives typed relationships with evidence quotes between entities." />
                )}
                {relationsQuery.isSuccess && relationsQuery.data.length > 0 && (
                  <ul className="flex flex-col gap-2.5">
                    {relationsQuery.data.map((rel) => (
                      <li key={rel.id} className="group rounded-2xl border border-neutral-200/90 bg-white p-4 transition-all hover:border-neutral-300 hover:shadow-sm">
                        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-neutral-900">
                          <span className="font-semibold">{rel.source_name}</span>
                          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-600 ring-1 ring-indigo-100">
                            {rel.relation}
                          </span>
                          <span className="font-semibold">{rel.target_name}</span>
                        </p>
                        {(rel.evidence ?? '').length > 0 && (
                          <blockquote className="mt-2.5 border-l-2 border-neutral-300 pl-3 text-[13px] italic leading-5 text-neutral-600">
                            {rel.evidence}
                          </blockquote>
                        )}
                        <p className="mt-2 text-[11px] font-medium text-neutral-400">page {rel.page_number ?? '—'}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
          </div>
        </>
      )}
    </Page>
  )
}

export default DocumentDetailsPage
