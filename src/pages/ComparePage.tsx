import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import Tabs from '@/components/ui/Tabs'
import EmptyState from '@/components/ui/EmptyState'
import StatusMessage from '@/components/StatusMessage'
import CitationList from '@/components/citations/CitationList'
import { getErrorMessage } from '@/api/client'
import { compareDocuments, diffDocuments } from '@/api/compare'
import { listDocuments } from '@/api/documents'
import type { ApiCompareResponse, ApiDiffResponse } from '@/api/types'
import { useUiStore } from '@/store/ui'
import { useHistoryStore } from '@/store/history'

type Mode = 'table' | 'diff'

/** Comparison workspace: aspect tables and version diffs, both fully cited. */
const ComparePage = function ComparePage(): JSX.Element {
  const notify = useUiStore((state) => state.notify)
  const recordHistory = useHistoryStore((state) => state.record)

  const [mode, setMode] = useState<Mode>('table')
  const [selected, setSelected] = useState<readonly string[]>([])
  // No hardcoded default: user must type detail per cell explicitly (50–2000).
  const [detailRaw, setDetailRaw] = useState('')
  const [table, setTable] = useState<ApiCompareResponse | null>(null)
  const [diff, setDiff] = useState<ApiDiffResponse | null>(null)
  const [diffOrder, setDiffOrder] = useState<readonly [string, string] | null>(null)

  const documentsQuery = useQuery({
    queryKey: ['documents', 'compare'],
    queryFn: () => listDocuments(100, 0),
    // Keep the selection list live while any document is still processing.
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

  const names = useMemo(() => {
    const map = new Map<string, string>()
    for (const doc of documentsQuery.data?.items ?? []) {
      map.set(doc.id, doc.filename)
    }
    return map
  }, [documentsQuery.data])

  const tableMutation = useMutation({
    mutationFn: (payload: { ids: readonly string[]; detail: number }) =>
      compareDocuments(payload.ids, payload.detail).then((response) => ({ response, ids: payload.ids })),
    onSuccess: ({ response, ids }) => {
      setDiff(null)
      setDiffOrder(null)
      setTable(response)
      const rows = response.rows ?? []
      const cites = response.citations ?? []
      recordHistory({
        kind: 'comparison',
        title: `Compared ${ids.length} documents`,
        detail: `${rows.length} aspects · ${cites.length} citations`,
      })
    },
    onError: (err: unknown) => {
      notify({ kind: 'error', title: 'Comparison failed', detail: getErrorMessage(err) })
    },
  })

  const diffMutation = useMutation({
    mutationFn: (ids: readonly [string, string]) =>
      diffDocuments(ids[0], ids[1]).then((response) => ({ response, ids })),
    onSuccess: ({ response, ids }) => {
      setTable(null)
      setDiff(response)
      setDiffOrder(ids)
      const added = response.added ?? []
      const removed = response.removed ?? []
      const modified = response.modified ?? []
      recordHistory({
        kind: 'comparison',
        title: `Diffed ${(names.get(ids[0]) ?? 'document')} → ${(names.get(ids[1]) ?? 'document')}`,
        detail: `${added.length} added · ${removed.length} removed · ${modified.length} modified`,
      })
    },
    onError: (err: unknown) => {
      notify({ kind: 'error', title: 'Diff failed', detail: getErrorMessage(err) })
    },
  })

  const toggle = (docId: string): void => {
    // Results describe the previous selection — clear them on any change.
    setTable(null)
    setDiff(null)
    setDiffOrder(null)
    setSelected((prev) => {
      if (prev.includes(docId)) return prev.filter((id) => id !== docId)
      const limit = mode === 'diff' ? 2 : 5
      if (prev.length >= limit) {
        notify({ kind: 'info', title: mode === 'diff' ? 'Pick exactly 2 documents for a diff.' : 'A comparison table supports at most 5 documents.' })
        return prev
      }
      return [...prev, docId]
    })
  }

  const parsedDetail = Number(detailRaw)
  const detailValid = detailRaw.trim().length > 0 && Number.isInteger(parsedDetail) && parsedDetail >= 50 && parsedDetail <= 2000

  const canRunTable = selected.length >= 2 && selected.length <= 5 && detailValid
  const canRunDiff = selected.length === 2

  const runTable = (): void => {
    if (!canRunTable || tableMutation.isPending) {
      if (detailRaw.trim().length === 0 || !detailValid) {
        notify({ kind: 'error', title: 'Enter detail per cell', detail: 'Type a value from 50 to 2000 — no default is applied.' })
      }
      return
    }
    tableMutation.mutate({ ids: selected, detail: parsedDetail })
  }

  const runDiff = (): void => {
    if (!canRunDiff || diffMutation.isPending) return
    const first = selected[0]
    const second = selected[1]
    if (first == null || second == null) return
    diffMutation.mutate([first, second])
  }

  const pending = tableMutation.isPending || diffMutation.isPending

  // Sanitized render views: a malformed payload renders partially, never throws.
  // (`?? []` keeps element types; Array.isArray would widen rows to any[].)
  const safeTable =
    table == null
      ? null
      : {
          ...table,
          documents: table.documents ?? [],
          rows: (table.rows ?? []).map((row, ri) => ({
            ...row,
            aspect: typeof row.aspect === 'string' ? row.aspect : `Aspect ${ri + 1}`,
            cells: (row.cells ?? []).map((cell) => ({
              ...cell,
              excerpt: typeof cell.excerpt === 'string' ? cell.excerpt : '',
            })),
          })),
          citations: table.citations ?? [],
        }
  const safeDiff =
    diff == null
      ? null
      : {
          ...diff,
          added: (diff.added ?? []).map((clause) => ({
            ...clause,
            text: typeof clause.text === 'string' ? clause.text : '',
          })),
          removed: (diff.removed ?? []).map((clause) => ({
            ...clause,
            text: typeof clause.text === 'string' ? clause.text : '',
          })),
          modified: (diff.modified ?? []).map((pair) => ({
            ...pair,
            old_text: typeof pair.old_text === 'string' ? pair.old_text : '',
            new_text: typeof pair.new_text === 'string' ? pair.new_text : '',
          })),
          citations: diff.citations ?? [],
        }

  return (
    <Page>
      <PageHeader
        title="Compare"
        description="Aspect tables across 2–5 documents, or clause-level diffs between two versions — all cited."
      />
      <div className="mb-1">
        <Tabs
          label="Comparison mode"
          active={mode}
          onChange={(id) => {
            setMode(id as Mode)
            setSelected([])
            setTable(null)
            setDiff(null)
          }}
          tabs={[
            { id: 'table', label: 'Comparison table' },
            { id: 'diff', label: 'Version diff' },
          ]}
        />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        {/* Selection */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{mode === 'diff' ? 'Two versions (old → new)' : 'Documents (2–5)'}</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">
              {mode === 'diff' ? 'Pick exactly two versions to diff.' : 'Pick 2–5 ready documents to compare.'}
            </p>
          </CardHeader>
          <CardContent>
            {documentsQuery.isPending && <StatusMessage kind="loading" title="Loading documents…" />}
            {documentsQuery.isError && (
              <StatusMessage kind="error" title="Could not load documents" detail={getErrorMessage(documentsQuery.error)} />
            )}
            {documentsQuery.isSuccess && readyDocs.length < 2 && (
              <EmptyState title="Need at least 2 ready documents" detail="Process documents first — only ready documents can be compared." />
            )}
            <ul className="flex flex-col gap-2">
              {readyDocs.map((doc) => {
                const isSelected = selected.includes(doc.id)
                return (
                  <li key={doc.id}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/60 shadow-sm ring-1 ring-indigo-500/20 dark:border-indigo-600 dark:bg-indigo-950/40'
                          : 'border-neutral-200/90 bg-white hover:border-neutral-300 dark:border-neutral-800 dark:bg-surface dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          toggle(doc.id)
                        }}
                        className="h-4 w-4 shrink-0 rounded accent-indigo-600"
                      />
                      <span className="min-w-0 flex-1 truncate text-xs sm:text-sm font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                        {doc.filename}
                      </span>
                      {mode === 'diff' && isSelected && (
                        <span className="shrink-0 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {selected[0] === doc.id ? 'OLD · 1' : 'NEW · 2'}
                        </span>
                      )}
                    </label>
                  </li>
                )
              })}
            </ul>
            {mode === 'table' && (
              <div className="field-stack mt-5">
                <label htmlFor="compare-detail" className="field-label">
                  Detail per cell *
                </label>
                <input
                  id="compare-detail"
                  type="number"
                  min={50}
                  max={2000}
                  step={50}
                  required
                  value={detailRaw}
                  placeholder="e.g. 400"
                  onChange={(event) => {
                    setDetailRaw(event.target.value)
                  }}
                  className="input-elegant max-w-[160px]"
                  aria-invalid={detailRaw.length > 0 && !detailValid}
                />
                {detailRaw.length > 0 && !detailValid ? (
                  <span className="text-xs text-red-600">Enter 50–2000.</span>
                ) : (
                  <span className="text-xs text-neutral-500">50 to 2000 characters per cell.</span>
                )}
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2.5 border-t border-neutral-100 pt-5 dark:border-neutral-800/80">
              {mode === 'table' ? (
                <Button variant="primary" loading={tableMutation.isPending} disabled={!canRunTable || pending} onClick={runTable}>
                  {tableMutation.isPending ? 'Comparing…' : 'Compare'}
                </Button>
              ) : (
                <>
                  <Button variant="primary" loading={diffMutation.isPending} disabled={!canRunDiff || pending} onClick={runDiff}>
                    {diffMutation.isPending ? 'Diffing…' : 'Diff versions'}
                  </Button>
                  {selected.length === 2 && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const [oldId, newId] = selected
                        if (oldId != null && newId != null) {
                          setDiff(null)
                          setDiffOrder(null)
                          setTable(null)
                          setSelected([newId, oldId])
                        }
                      }}
                    >
                      Swap versions
                    </Button>
                  )}
                </>
              )}
              {selected.length > 0 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSelected([])
                    setTable(null)
                    setDiff(null)
                    setDiffOrder(null)
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
            {mode === 'diff' && selected.length === 2 && selected[0] != null && selected[1] != null && (
              <p className="mt-3 rounded-xl bg-neutral-50 px-3.5 py-2 text-xs leading-5 text-neutral-600 dark:bg-neutral-900/50 dark:text-neutral-400">
                Old: <strong className="font-semibold text-neutral-900 dark:text-neutral-200">{names.get(selected[0])}</strong> → New:{' '}
                <strong className="font-semibold text-neutral-900 dark:text-neutral-200">{names.get(selected[1])}</strong>
              </p>
            )}
          </CardContent>
        </Card>
        {/* Results */}
        <div className="lg:col-span-2">
          {pending && <StatusMessage kind="loading" title={mode === 'diff' ? 'Computing version diff…' : 'Building comparison table…'} />}
          {!pending && (tableMutation.isError || diffMutation.isError) && (
            <div className="mb-4">
              <StatusMessage
                kind="error"
                title={mode === 'diff' ? 'Diff failed' : 'Comparison failed'}
                detail={getErrorMessage(tableMutation.error ?? diffMutation.error)}
                actionLabel="Retry"
                onAction={() => {
                  if (mode === 'diff') {
                    if (canRunDiff) runDiff()
                  } else if (canRunTable) runTable()
                }}
              />
            </div>
          )}
          {safeTable == null && safeDiff == null && !pending && (
            <EmptyState
              title={mode === 'diff' ? 'No diff generated yet' : 'No comparison generated yet'}
              detail={mode === 'diff' ? 'Select exactly two document versions and run the diff.' : 'Select 2–5 ready documents, set detail per cell, and run the comparison.'}
            />
          )}
          {safeTable != null && (
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader><CardTitle>Comparison table</CardTitle></CardHeader>
                <CardContent className="p-0">
                  {safeTable.rows.length === 0 ? (
                    <div className="p-6">
                      <StatusMessage kind="empty" title="No shared aspects" detail="The selected documents share no section headings to align." />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col" className="w-1/4">Aspect</th>
                            {safeTable.documents.map((doc) => (
                              <th key={doc.id} scope="col">
                                <Link to={`/documents/${doc.id}`} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                                  {doc.filename}
                                </Link>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {safeTable.rows.map((row, ri) => (
                            <tr key={`${row.aspect}-${ri}`}>
                              <td className="font-semibold text-neutral-900 dark:text-neutral-100 align-top">{row.aspect}</td>
                              {row.cells.map((cell) => (
                                <td key={cell.document_id} className="align-top text-xs sm:text-sm">
                                  {cell.excerpt.length > 0 ? (
                                    <>
                                      <span className="text-neutral-700 dark:text-neutral-300 leading-relaxed">{cell.excerpt}</span>
                                      <span className="mt-1.5 block text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                                        p.{cell.page_number ?? '—'}
                                        {cell.section ? ` · ${cell.section}` : ''}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-neutral-400">—</span>
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Evidence ({safeTable.citations.length})</CardTitle></CardHeader>
                <CardContent>
                  <CitationList citations={safeTable.citations} documentNames={names} />
                </CardContent>
              </Card>
            </div>
          )}
          {safeDiff != null && (
            <div className="flex flex-col gap-6">
              {diffOrder != null && (
                <div className="flex items-center gap-2 rounded-xl bg-neutral-100/70 dark:bg-neutral-800/60 px-4 py-2.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  <span>{names.get(diffOrder[0])}</span>
                  <span aria-hidden="true" className="text-neutral-400">→</span>
                  <span>{names.get(diffOrder[1])}</span>
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle className="text-sm font-semibold text-green-700 dark:text-green-400">+ Added clauses ({safeDiff.added.length})</CardTitle></CardHeader>
                  <CardContent>
                    {safeDiff.added.length === 0 ? (
                      <StatusMessage kind="empty" title="No added clauses" />
                    ) : (
                      <ul className="flex flex-col gap-2.5">
                        {safeDiff.added.map((clause, i) => (
                          <li key={`added-${i}-${clause.text.slice(0, 32)}`} className="rounded-xl border border-green-200 bg-green-50/80 p-3.5 text-xs sm:text-sm text-green-950 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-200">
                            {clause.text}
                            <span className="mt-1.5 block text-[11px] font-medium opacity-75">
                              page {clause.page_number ?? '—'}{clause.section ? ` · ${clause.section}` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle className="text-sm font-semibold text-red-700 dark:text-red-400">- Removed clauses ({safeDiff.removed.length})</CardTitle></CardHeader>
                  <CardContent>
                    {safeDiff.removed.length === 0 ? (
                      <StatusMessage kind="empty" title="No removed clauses" />
                    ) : (
                      <ul className="flex flex-col gap-2.5">
                        {safeDiff.removed.map((clause, i) => (
                          <li key={`removed-${i}-${clause.text.slice(0, 32)}`} className="rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-xs sm:text-sm text-red-950 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                            {clause.text}
                            <span className="mt-1.5 block text-[11px] font-medium opacity-75">
                              page {clause.page_number ?? '—'}{clause.section ? ` · ${clause.section}` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardHeader><CardTitle className="text-sm font-semibold text-amber-700 dark:text-amber-400">~ Modified clauses ({safeDiff.modified.length})</CardTitle></CardHeader>
                <CardContent>
                  {safeDiff.modified.length === 0 ? (
                    <StatusMessage kind="empty" title="None" detail="No replaced clauses detected." />
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {safeDiff.modified.map((pair, i) => (
                        <li key={`mod-${i}-${pair.old_text.slice(0, 32)}`} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs sm:text-sm dark:border-amber-900/60 dark:bg-amber-950/30">
                          <p className="text-red-700 dark:text-red-400 line-through leading-relaxed">{pair.old_text}</p>
                          <p className="mt-1.5 text-green-800 dark:text-green-300 leading-relaxed">{pair.new_text}</p>
                          <p className="mt-1.5 text-[11px] font-medium text-neutral-500">
                            p.{pair.old_page ?? '—'} → p.{pair.new_page ?? '—'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Evidence ({safeDiff.citations.length})</CardTitle></CardHeader>
                <CardContent>
                  <CitationList citations={safeDiff.citations} documentNames={names} />
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </Page>
  )
}

export default ComparePage
