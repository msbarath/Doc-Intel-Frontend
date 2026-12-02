import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Button from '@/components/primitives/Button'
import Badge from '@/components/primitives/Badge'
import { Card, CardContent } from '@/components/primitives/Card'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import EmptyState from '@/components/ui/EmptyState'
import StatusMessage from '@/components/StatusMessage'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { getErrorMessage } from '@/api/client'
import {
  deleteDocument,
  listDocuments,
  processDocument,
  uploadDocumentSmart,
  validateFile,
  SUPPORTED_EXTENSIONS,
  MAX_UPLOAD_BYTES,
} from '@/api/documents'
import { extractGraph } from '@/api/graph'
import type { ApiDocument } from '@/api/types'
import { useUiStore } from '@/store/ui'
import { useHistoryStore } from '@/store/history'

const PAGE_SIZE = 20

const formatBytes = function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const formatDate = function formatDate(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

const statusVariant = function statusVariant(status: string): 'success' | 'destructive' | 'warning' | 'default' {
  const normalized = status.toLowerCase()
  if (normalized === 'ready') return 'success'
  if (normalized === 'failed') return 'destructive'
  if (normalized === 'processing' || normalized === 'uploaded') return 'warning'
  return 'default'
}

const docType = function docType(doc: ApiDocument): 'pdf' | 'docx' | 'image' | 'other' {
  const name = doc.filename.toLowerCase()
  if (name.endsWith('.pdf')) return 'pdf'
  if (name.endsWith('.docx')) return 'docx'
  if (/\.(png|jpg|jpeg|tiff|tif)$/.test(name)) return 'image'
  return 'other'
}

type StatusFilter = 'all' | 'uploaded' | 'processing' | 'ready' | 'failed'
type TypeFilter = 'all' | 'pdf' | 'docx' | 'image' | 'other'
type SortKey = 'newest' | 'oldest' | 'name' | 'size'

const ACCEPT_ATTR = SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`).join(',')
const MAX_MB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))

/** Full document management workspace: upload, search, filter, sort, bulk actions. */
const DocumentsPage = function DocumentsPage(): JSX.Element {
  const queryClient = useQueryClient()
  const notify = useUiStore((state) => state.notify)
  const confirm = useUiStore((state) => state.confirm)
  const recordHistory = useHistoryStore((state) => state.record)
  const fileInput = useRef<HTMLInputElement>(null)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [sortKey, setSortKey] = useState<SortKey>('newest')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<readonly string[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState<readonly { id: string; name: string; percent: number }[]>([])
  const [busyIds, setBusyIds] = useState<readonly string[]>([])
  const uploadControllers = useRef(new Map<string, AbortController>())

  // Debounce search so each keystroke does not fire a server request.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search)
      setPage(0)
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [search])

  // Server-backed search/filter/sort/pagination: the whole library is
  // reachable page by page instead of a capped first-page snapshot.
  const documentsQuery = useQuery({
    queryKey: ['documents', 'workspace', debouncedSearch, statusFilter, typeFilter, sortKey, page],
    queryFn: ({ signal }) =>
      listDocuments(PAGE_SIZE, page * PAGE_SIZE, {
        search: debouncedSearch.trim().length > 0 ? debouncedSearch : undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        fileType: typeFilter === 'all' ? undefined : typeFilter,
        sort: sortKey,
        signal,
      }),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      const active = items.some((doc) => ['uploaded', 'processing'].includes((doc.status ?? '').toLowerCase()))
      return active ? 5000 : false
    },
    placeholderData: (previous) => previous,
  })

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['documents'] })
  }

  const cancelUpload = (uploadId: string): void => {
    uploadControllers.current.get(uploadId)?.abort()
  }

  const uploadFiles = (files: readonly File[]): void => {
    const valid: File[] = []
    for (const file of files) {
      const problem = validateFile(file)
      if (problem != null) {
        notify({ kind: 'error', title: `Cannot upload ${file.name}`, detail: problem })
      } else {
        valid.push(file)
      }
    }
    for (const [index, file] of valid.entries()) {
      const uploadId = `${file.name}::${file.size}::${file.lastModified}::${index}::${Date.now()}`
      const controller = new AbortController()
      uploadControllers.current.set(uploadId, controller)
      setUploading((prev) => [...prev, { id: uploadId, name: file.name, percent: 0 }])
      void uploadDocumentSmart(
        file,
        (progress) => {
          const percent =
            progress.total != null && progress.total > 0
              ? Math.min(99, Math.round((progress.loaded / progress.total) * 100))
              : 0
          setUploading((prev) => prev.map((u) => (u.id === uploadId ? { ...u, percent } : u)))
        },
        { signal: controller.signal },
      )
        .then((doc) => {
          notify({ kind: 'success', title: 'Upload complete', detail: doc.filename })
          recordHistory({ kind: 'upload', title: `Uploaded ${doc.filename}`, detail: `${formatBytes(doc.size_bytes)}` })
          // Auto-enqueue processing so the doc moves toward Ready without a second click.
          return processDocument(doc.id)
            .then((jobId) => {
              notify({ kind: 'info', title: 'Processing started', detail: `Job ${jobId}` })
            })
            .catch((err: unknown) => {
              notify({ kind: 'error', title: 'Processing could not start', detail: getErrorMessage(err) })
            })
        })
        .catch((err: unknown) => {
          const cancelled =
            (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError') ||
            (typeof err === 'object' &&
              err !== null &&
              'code' in err &&
              (err as { code?: unknown }).code === 'ERR_CANCELED')
          if (cancelled) {
            notify({ kind: 'info', title: `Upload cancelled: ${file.name}` })
            return
          }
          notify({ kind: 'error', title: `Upload failed: ${file.name}`, detail: getErrorMessage(err) })
        })
        .finally(() => {
          uploadControllers.current.delete(uploadId)
          setUploading((prev) => prev.filter((u) => u.id !== uploadId))
          invalidate()
        })
    }
  }

  const uploadMutationPending = uploading.length > 0

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = event.target.files != null ? Array.from(event.target.files) : []
    event.target.value = ''
    if (files.length > 0) uploadFiles(files)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragOver(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) uploadFiles(files)
  }

  const runOnDocs = (ids: readonly string[], action: (id: string) => Promise<string>, verb: string): void => {
    setBusyIds((prev) => [...prev, ...ids.filter((id) => !prev.includes(id))])
    void Promise.allSettled(ids.map((id) => action(id)))
      .then((results) => {
        const ok = results.filter((r) => r.status === 'fulfilled').length
        const failed = results.length - ok
        if (ok > 0) notify({ kind: 'success', title: `${verb} started for ${ok} document${ok === 1 ? '' : 's'}.` })
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            notify({ kind: 'error', title: `${verb} failed`, detail: getErrorMessage(result.reason) })
          } else if (verb === 'Processing' && ids[index] != null) {
            recordHistory({ kind: 'upload', title: `${verb} enqueued`, detail: `Job ${result.value}` })
          }
        })
        if (failed === 0) setSelected([])
        invalidate()
      })
      .catch((err: unknown) => {
        notify({ kind: 'error', title: `${verb} failed`, detail: getErrorMessage(err) })
      })
      .finally(() => {
        setBusyIds((prev) => prev.filter((id) => !ids.includes(id)))
      })
  }

  /** Permanently delete one document with a typed confirmation dialog. */
  const handleDeleteOne = (doc: ApiDocument): void => {
    void confirm({
      title: `Delete "${doc.filename}"?`,
      detail:
        'This permanently removes the document, its chunks, knowledge graph, and stored file. ' +
        'This action cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'destructive',
    })
      .then((confirmed) => {
        if (!confirmed) return
        runDeleteDocs([doc.id])
      })
      .catch(() => {
        notify({ kind: 'error', title: 'Could not delete', detail: 'Please try again.' })
      })
  }

  /** Delete every selected document after one combined confirmation. */
  const handleDeleteSelected = (): void => {
    const ids = selected
    if (ids.length === 0) return
    void confirm({
      title: `Delete ${ids.length} document${ids.length === 1 ? '' : 's'}?`,
      detail:
        'Each document, its chunks, knowledge graph, and stored file will be ' +
        'permanently removed. This action cannot be undone.',
      confirmLabel: 'Delete all',
      tone: 'destructive',
    })
      .then((confirmed) => {
        if (!confirmed) return
        runDeleteDocs(ids)
      })
      .catch(() => {
        notify({ kind: 'error', title: 'Could not delete', detail: 'Please try again.' })
      })
  }

  /** Drive the actual DELETE calls with consistent busy/result reporting. */
  const runDeleteDocs = (ids: readonly string[]): void => {
    setBusyIds((prev) => [...prev, ...ids.filter((id) => !prev.includes(id))])
    void Promise.allSettled(ids.map((id) => deleteDocument(id)))
      .then((results) => {
        const ok = results.filter((r) => r.status === 'fulfilled').length
        const failed = results.length - ok
        if (ok > 0) {
          notify({ kind: 'success', title: `Deleted ${ok} document${ok === 1 ? '' : 's'}.` })
          setSelected((prev) => prev.filter((id) => !ids.includes(id)))
        }
        if (failed > 0) {
          const firstError = results.find((r) => r.status === 'rejected')
          const detail = firstError ? getErrorMessage(firstError.reason) : undefined
          notify({
            kind: 'error',
            title: `Could not delete ${failed} document${failed === 1 ? '' : 's'}`,
            ...(detail != null ? { detail } : {}),
          })
        }
        invalidate()
      })
      .catch((err: unknown) => {
        notify({
          kind: 'error',
          title: 'Could not delete documents',
          detail: getErrorMessage(err),
        })
      })
      .finally(() => {
        setBusyIds((prev) => prev.filter((id) => !ids.includes(id)))
      })
  }

  // Rows arrive already searched/filtered/sorted from the server; the
  // page holds exactly one server page (type filter included).
  const pageItems = useMemo(
    () => documentsQuery.data?.items ?? [],
    [documentsQuery.data],
  )
  const totalFromServer = documentsQuery.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(totalFromServer / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  // Clamp the page cursor when filters shrink the result set beneath it.
  useEffect(() => {
    if (page > pageCount - 1) setPage(pageCount - 1)
  }, [page, pageCount])
  const allSelected = pageItems.length > 0 && pageItems.every((doc) => selected.includes(doc.id))

  const toggleSelect = (id: string): void => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]))
  }

  const toggleSelectAll = (): void => {
    if (allSelected) {
      setSelected((prev) => prev.filter((id) => !pageItems.some((doc) => doc.id === id)))
    } else {
      setSelected((prev) => [...prev, ...pageItems.map((doc) => doc.id).filter((id) => !prev.includes(id))])
    }
  }

  return (
    <Page>
      <PageHeader
        title="Documents"
        description="Upload, track processing, and open documents for inspection. Processing starts automatically after upload."
        actions={
          <>
            <Button variant="default" size="sm" onClick={() => invalidate()}>
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={() => fileInput.current?.click()} disabled={uploadMutationPending}>
              {uploadMutationPending ? 'Uploading…' : 'Upload document'}
            </Button>
          </>
        }
      />
      <input
        ref={fileInput}
        type="file"
        className="hidden"
        multiple
        accept={ACCEPT_ATTR}
        onChange={handleFileChange}
      />
      {/* Drop zone — plain div (no nested interactive): keyboard users use Browse button */}
      {/* Drop zone — plain div (no nested interactive): keyboard users use Browse button */}
      <div
        aria-label="Drop files here to upload"
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => {
          setDragOver(false)
        }}
        onDrop={handleDrop}
        className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-8 py-8 text-center transition-all duration-200 ${
          dragOver
            ? 'border-indigo-500 bg-indigo-50/70 shadow-[0_0_20px_-3px_rgb(99_102_241/0.25)] dark:bg-indigo-950/40'
            : 'border-neutral-200/90 bg-white hover:border-neutral-300 hover:bg-neutral-50/50 dark:border-neutral-800 dark:bg-surface dark:hover:bg-neutral-900/40'
        }`}
      >
        <span
          aria-hidden="true"
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 shadow-sm ring-1 ring-indigo-500/10 dark:bg-indigo-950 dark:text-indigo-400 dark:ring-indigo-400/20"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </span>
        <p className="text-sm font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
          Drag &amp; drop files here to upload
        </p>
        <p className="mt-1 text-xs sm:text-[13px] text-neutral-500">
          or{' '}
          <button
            type="button"
            className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline dark:text-indigo-400"
            onClick={() => fileInput.current?.click()}
          >
            browse your files
          </button>{' '}
          — PDF, DOCX, PNG, JPG, TIFF up to {MAX_MB} MB.
        </p>
      </div>
      {uploading.map((u) => (
        <div key={u.id} className="rounded-2xl border border-neutral-200/90 bg-white px-5 py-4 shadow-sm dark:border-neutral-800 dark:bg-surface" role="status">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">{u.name}</span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="text-xs font-semibold tabular-nums text-neutral-500">{u.percent}%</span>
              <button
                type="button"
                onClick={() => cancelUpload(u.id)}
                aria-label={`Cancel upload of ${u.name}`}
                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 dark:hover:bg-red-950/50"
              >
                Cancel
              </button>
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-indigo-500 transition-all duration-200" style={{ width: `${u.percent}%` }} />
          </div>
        </div>
      ))}
      {/* Toolbar */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="field-stack min-w-0">
              <label htmlFor="docs-search" className="field-label">
                Search documents
              </label>
              <input
                id="docs-search"
                type="search"
                value={search}
                placeholder="Search by filename…"
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(0)
                }}
                className="input-elegant"
              />
            </div>
            <div className="field-stack">
              <label htmlFor="docs-status" className="field-label">
                Status
              </label>
              <select
                id="docs-status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter)
                  setPage(0)
                }}
                className="select-elegant"
              >
                <option value="all">All statuses</option>
                <option value="uploaded">Uploaded</option>
                <option value="processing">Processing</option>
                <option value="ready">Ready</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div className="field-stack">
              <label htmlFor="docs-type" className="field-label">
                Type
              </label>
              <select
                id="docs-type"
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value as TypeFilter)
                  setPage(0)
                }}
                className="select-elegant"
              >
                <option value="all">All types</option>
                <option value="pdf">PDF</option>
                <option value="docx">DOCX</option>
                <option value="image">Images</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="field-stack">
              <label htmlFor="docs-sort" className="field-label">
                Sort by
              </label>
              <select
                id="docs-sort"
                value={sortKey}
                onChange={(event) => {
                  setSortKey(event.target.value as SortKey)
                }}
                className="select-elegant"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="name">Name A–Z</option>
                <option value="size">Largest first</option>
              </select>
            </div>
          </div>
          {selected.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2.5 rounded-xl bg-neutral-50/80 p-3 dark:bg-neutral-900/60" role="toolbar" aria-label="Bulk actions">
              <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">{selected.length} selected</span>
              <Button size="sm" onClick={() => runOnDocs(selected, processDocument, 'Processing')}>
                Process / retry
              </Button>
              <Button size="sm" variant="ghost" onClick={() => runOnDocs(selected, extractGraph, 'Graph extraction')}>
                Extract graph
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleDeleteSelected}
                className="text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
              >
                Delete all
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])} className="ml-auto">
                Clear selection
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      {/* List */}
      {documentsQuery.isPending && <SkeletonBlock />}
      {documentsQuery.isError && (
        <StatusMessage kind="error" title="Could not load documents" detail={getErrorMessage(documentsQuery.error)} />
      )}
      {documentsQuery.isSuccess && totalFromServer === 0 && (
        <EmptyState
          title={debouncedSearch.trim().length > 0 || statusFilter !== 'all' || typeFilter !== 'all' ? 'No documents match' : 'No documents yet'}
          detail={
            debouncedSearch.trim().length > 0 || statusFilter !== 'all' || typeFilter !== 'all'
              ? 'Try clearing the search or choosing different filters.'
              : 'Upload your first document to start building your knowledge workspace.'
          }
          actionLabel={debouncedSearch.trim().length === 0 && statusFilter === 'all' && typeFilter === 'all' ? 'Upload document' : undefined}
          onAction={debouncedSearch.trim().length === 0 && statusFilter === 'all' && typeFilter === 'all' ? () => fileInput.current?.click() : undefined}
        />
      )}
      {documentsQuery.isSuccess && totalFromServer > 0 && (
        <Card>
          <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5 dark:border-neutral-800/80">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Select all on page"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded accent-indigo-600 dark:accent-indigo-500"
              />
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Select all
              </span>
            </label>
            <span className="text-xs font-medium text-neutral-500">
              Page {safePage + 1} of {pageCount} · {totalFromServer} document{totalFromServer === 1 ? '' : 's'}
            </span>
          </div>
          <CardContent className="p-0">
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
              {pageItems.map((doc) => {
                const busy = busyIds.includes(doc.id)
                const failed = (doc.status ?? '').toLowerCase() === 'failed'
                const type = docType(doc)
                return (
                  <li
                    key={doc.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 transition-colors hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        aria-label={`Select ${doc.filename}`}
                        checked={selected.includes(doc.id)}
                        onChange={() => toggleSelect(doc.id)}
                        className="h-4 w-4 shrink-0 rounded accent-indigo-600 dark:accent-indigo-500"
                      />
                      <span
                        className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-[10px] font-bold uppercase text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                        aria-hidden="true"
                      >
                        {type}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="block truncate text-sm font-semibold tracking-tight text-neutral-900 hover:text-indigo-600 hover:underline dark:text-neutral-100 dark:hover:text-indigo-400"
                        >
                          {doc.filename}
                        </Link>
                        <p className="mt-0.5 text-xs text-neutral-500">
                          {formatBytes(doc.size_bytes)} · {formatDate(doc.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100 dark:border-neutral-800/60">
                      <Badge variant={statusVariant(doc.status ?? '')} className="shrink-0">
                        {doc.status}
                      </Badge>
                      <div className="flex shrink-0 items-center gap-1">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:hover:bg-indigo-950/60 dark:text-indigo-400"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runOnDocs([doc.id], processDocument, failed ? 'Retry' : 'Processing')}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          {failed ? 'Retry' : 'Process'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runOnDocs([doc.id], extractGraph, 'Graph extraction')}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          Graph
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteOne(doc)}
                          aria-label={`Delete ${doc.filename}`}
                          title="Delete document"
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center justify-between gap-3 border-t border-neutral-100 px-5 py-3.5 dark:border-neutral-800/80">
              <Button size="sm" variant="ghost" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                ← Previous
              </Button>
              <span className="text-xs font-medium text-neutral-500">
                Page {safePage + 1} of {pageCount}
              </span>
              <Button size="sm" variant="ghost" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                Next →
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </Page>
  )
}

export default DocumentsPage
