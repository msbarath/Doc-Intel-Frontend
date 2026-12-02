import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import Collapsible from '@/components/ui/Collapsible'
import EmptyState from '@/components/ui/EmptyState'
import StatusMessage from '@/components/StatusMessage'
import CitationList from '@/components/citations/CitationList'
import { getErrorMessage } from '@/api/client'
import { listDocuments } from '@/api/documents'
import { synthesizeGaps } from '@/api/synthesis'
import type { ApiCitation, ApiFinding, ApiSynthesis } from '@/api/types'
import { useUiStore } from '@/store/ui'
import { useHistoryStore } from '@/store/history'

/** Copy text to the clipboard with user feedback. Returns true on success. */
const copyText = async function copyText(
  text: string,
  notify: (toast: { kind: 'success' | 'error'; title: string; detail?: string }) => void,
): Promise<boolean> {
  try {
    const clipboard = navigator.clipboard
    if (clipboard == null || typeof clipboard.writeText !== 'function') {
      notify({ kind: 'error', title: 'Copy failed', detail: 'Clipboard is unavailable in this browser context.' })
      return false
    }
    await clipboard.writeText(text)
    notify({ kind: 'success', title: 'Copied to clipboard.' })
    return true
  } catch {
    notify({ kind: 'error', title: 'Copy failed', detail: 'Your browser blocked clipboard access.' })
    return false
  }
}

/** Download text as a file (fully client-side, no backend needed). */
const downloadText = function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)
}

/** Sanitize a finding list: malformed payloads render partially, never throw. */
const sanitizeFindings = function sanitizeFindings(
  items: readonly ApiFinding[] | null | undefined,
): ApiFinding[] {
  // (`?? []` keeps element types; Array.isArray would widen items to any[].)
  const list = items ?? []
  return list.map((finding) => ({
    ...finding,
    statement: typeof finding.statement === 'string' ? finding.statement : '',
    citations: Array.isArray(finding.citations) ? finding.citations : [],
  }))
}

const citationLine = function citationLine(citation: ApiCitation, documentNames: ReadonlyMap<string, string>): string {
  const name = documentNames.get(citation.document_id) ?? citation.document_id
  const where = `p.${citation.page_number ?? '—'}${citation.section ? ` ${citation.section}` : ''}`
  return `- ${name} (${where}): ${citation.quote ?? ''}`
}

const FindingSection = function FindingSection({
  title,
  items,
  documentNames,
  notify,
}: {
  readonly title: string
  readonly items: readonly ApiFinding[]
  readonly documentNames: ReadonlyMap<string, string>
  readonly notify: (toast: { kind: 'success' | 'error'; title: string; detail?: string }) => void
}): JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? items : items.slice(0, 3)
  const asMarkdown = (): string => {
    const lines = [`## ${title}`, '']
    for (const finding of items) {
      lines.push(`- ${finding.statement}`)
      for (const citation of finding.citations) {
        lines.push(`  ${citationLine(citation, documentNames)}`)
      }
    }
    return lines.join('\n')
  }
  return (
    <Collapsible
      title={`${title} (${items.length})`}
      meta={
        items.length > 0 ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              void copyText(asMarkdown(), notify)
            }}
            className="shrink-0 rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Copy section
          </button>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <StatusMessage kind="empty" title="None found" detail="The backend reported no items in this section." />
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {visible.map((finding, i) => (
              <li key={`${title}-${i}`}>
                <p className="text-sm font-medium text-neutral-900">{finding.statement}</p>
                <div className="mt-2">
                  <CitationList citations={finding.citations} documentNames={documentNames} />
                </div>
              </li>
            ))}
          </ul>
          {items.length > 3 && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => {
                setExpanded(!expanded)
              }}
            >
              {expanded ? 'Show less' : `Show all ${items.length}`}
            </Button>
          )}
        </>
      )}
    </Collapsible>
  )
}

/** Research synthesis workspace: themes, approaches, limitations, gaps — all cited. */
const SynthesisPage = function SynthesisPage(): JSX.Element {
  const notify = useUiStore((state) => state.notify)
  const recordHistory = useHistoryStore((state) => state.record)

  const [selected, setSelected] = useState<readonly string[]>([])
  // No hardcoded default: user must type items per section explicitly (1–20).
  const [maxItemsRaw, setMaxItemsRaw] = useState('')
  const [result, setResult] = useState<ApiSynthesis | null>(null)

  const documentsQuery = useQuery({
    queryKey: ['documents', 'synthesis'],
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

  const documentNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const doc of documentsQuery.data?.items ?? []) {
      map.set(doc.id, doc.filename)
    }
    return map
  }, [documentsQuery.data])

  const synthesisMutation = useMutation({
    mutationFn: (payload: { ids: readonly string[]; maxItems: number }) =>
      synthesizeGaps(payload.ids, payload.maxItems),
    onSuccess: (response, payload) => {
      setResult(response)
      const themes = response.themes ?? []
      const gaps = response.gaps ?? []
      recordHistory({
        kind: 'synthesis',
        title: `Synthesis over ${payload.ids.length} documents`,
        detail: `${themes.length} themes · ${gaps.length} gaps`,
      })
    },
    onError: (err: unknown) => {
      notify({ kind: 'error', title: 'Synthesis failed', detail: getErrorMessage(err) })
    },
  })

  const toggle = (docId: string): void => {
    // Results describe the previous selection — clear them on any change.
    setResult(null)
    setSelected((prev) => {
      if (prev.includes(docId)) return prev.filter((id) => id !== docId)
      if (prev.length >= 5) {
        notify({ kind: 'info', title: 'Synthesis supports at most 5 documents.' })
        return prev
      }
      return [...prev, docId]
    })
  }

  const parsedMaxItems = Number(maxItemsRaw)
  const maxItemsValid =
    maxItemsRaw.trim().length > 0 && Number.isInteger(parsedMaxItems) && parsedMaxItems >= 1 && parsedMaxItems <= 20

  const canRun = selected.length >= 2 && selected.length <= 5 && maxItemsValid

  const runSynthesis = (): void => {
    if (!canRun || synthesisMutation.isPending) {
      if (!maxItemsValid) {
        notify({ kind: 'error', title: 'Enter items per section', detail: 'Type a value from 1 to 20 — no default is applied.' })
      }
      return
    }
    synthesisMutation.mutate({ ids: selected, maxItems: parsedMaxItems })
  }

  // Sanitized render view: a malformed payload renders partially, never throws.
  const safeResult =
    result == null
      ? null
      : {
          ...result,
          themes: (result.themes ?? []).map((theme, ti) => ({
            ...theme,
            label: typeof theme.label === 'string' && theme.label.length > 0 ? theme.label : `Theme ${ti + 1}`,
            summary: typeof theme.summary === 'string' ? theme.summary : '',
            citations: theme.citations ?? [],
          })),
          common_approaches: sanitizeFindings(result.common_approaches),
          limitations: sanitizeFindings(result.limitations),
          gaps: sanitizeFindings(result.gaps),
          citations: result.citations ?? [],
        }

  const downloadMarkdown = (): void => {
    if (safeResult == null) return
    const lines = ['# Research synthesis', '']
    lines.push('## Key themes', '')
    for (const theme of safeResult.themes) {
      lines.push(`### ${theme.label}`, '', theme.summary, '', `Covered by ${theme.document_count} document(s).`, '')
      for (const citation of theme.citations) {
        lines.push(citationLine(citation, documentNames))
      }
      lines.push('')
    }
    const sections: [string, readonly ApiFinding[]][] = [
      ['Existing approaches', safeResult.common_approaches],
      ['Common limitations', safeResult.limitations],
      ['Research gaps', safeResult.gaps],
    ]
    for (const [heading, items] of sections) {
      lines.push(`## ${heading}`, '')
      for (const finding of items) {
        lines.push(`- ${finding.statement}`)
        for (const citation of finding.citations) {
          lines.push(`  ${citationLine(citation, documentNames)}`)
        }
      }
      lines.push('')
    }
    downloadText('research-synthesis.md', lines.join('\n'))
    notify({ kind: 'success', title: 'Synthesis downloaded as Markdown.' })
  }

  return (
    <Page>
      <PageHeader
        title="Research synthesis"
        description="Surface shared themes, common approaches, limitations, and research gaps across 2–5 documents. Every claim is cited."
        actions={
          result != null ? (
            <Button variant="default" size="sm" onClick={downloadMarkdown}>
              Download .md
            </Button>
          ) : undefined
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Documents ({selected.length}/5)</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">Select 2–5 ready documents to synthesize.</p>
          </CardHeader>
          <CardContent>
            {documentsQuery.isPending && <StatusMessage kind="loading" title="Loading documents…" />}
            {documentsQuery.isError && (
              <StatusMessage kind="error" title="Could not load documents" detail={getErrorMessage(documentsQuery.error)} />
            )}
            {documentsQuery.isSuccess && readyDocs.length < 2 && (
              <EmptyState title="Need at least 2 ready documents" detail="Process documents first — only ready documents can be synthesized." />
            )}
            <ul className="flex flex-col gap-2">
              {readyDocs.map((doc) => (
                <li key={doc.id}>
                  <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-all hover:shadow-sm ${
                    selected.includes(doc.id)
                      ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-300'
                      : 'border-neutral-200/90 bg-white hover:border-neutral-300'
                  }`}>
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors ${
                      selected.includes(doc.id)
                        ? 'border-indigo-600 bg-indigo-600'
                        : 'border-neutral-300 bg-white'
                    }`}>
                      {selected.includes(doc.id) && (
                        <svg className="h-3 w-3 text-white" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      checked={selected.includes(doc.id)}
                      onChange={() => {
                        toggle(doc.id)
                      }}
                      className="sr-only"
                    />
                    <span className={`truncate text-sm font-semibold tracking-tight ${
                      selected.includes(doc.id) ? 'text-indigo-900' : 'text-neutral-800'
                    }`}>{doc.filename}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="field-stack mt-5">
              <label htmlFor="synth-max" className="field-label">
                Items per section *
              </label>
              <input
                id="synth-max"
                type="number"
                min={1}
                max={20}
                required
                value={maxItemsRaw}
                placeholder="e.g. 5"
                onChange={(event) => {
                  setMaxItemsRaw(event.target.value)
                  setResult(null)
                }}
                className="input-elegant max-w-[140px]"
                aria-invalid={maxItemsRaw.length > 0 && !maxItemsValid}
              />
              {maxItemsRaw.length > 0 && !maxItemsValid ? (
                <span className="text-xs text-red-600">Enter 1–20.</span>
              ) : (
                <span className="text-xs text-neutral-500">Required — 1 to 20 items per section.</span>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5 border-t border-neutral-100 pt-5">
              <Button
                variant="primary"
                loading={synthesisMutation.isPending}
                disabled={!canRun}
                onClick={runSynthesis}
              >
                {synthesisMutation.isPending ? 'Synthesizing…' : 'Generate synthesis'}
              </Button>
              {selected.length > 0 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSelected([])
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6 lg:col-span-2">
          {synthesisMutation.isPending && <StatusMessage kind="loading" title="Synthesizing themes and gaps…" />}
          {!synthesisMutation.isPending && synthesisMutation.isError && (
            <StatusMessage
              kind="error"
              title="Synthesis failed"
              detail={getErrorMessage(synthesisMutation.error)}
              actionLabel="Retry"
              onAction={() => {
                runSynthesis()
              }}
            />
          )}
          {safeResult == null && !synthesisMutation.isPending && (
            <EmptyState title="No synthesis yet" detail="Select 2–5 ready documents and generate a synthesis." />
          )}
          {safeResult != null && (
            <div className="flex flex-col gap-4">
              <Collapsible
                title={`Key themes (${safeResult.themes.length})`}
                meta={
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      const lines = ['## Key themes', '']
                      for (const theme of safeResult.themes) {
                        lines.push(`### ${theme.label}`, '', theme.summary, '')
                        for (const citation of theme.citations) {
                          lines.push(citationLine(citation, documentNames))
                        }
                        lines.push('')
                      }
                      void copyText(lines.join('\n'), notify)
                    }}
                    className="shrink-0 rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    Copy section
                  </button>
                }
              >
                {safeResult.themes.length === 0 ? (
                  <StatusMessage kind="empty" title="No shared themes" detail="The selected documents share no aspects." />
                ) : (
                  <ul className="flex flex-col gap-5">
                    {safeResult.themes.map((theme, ti) => (
                      <li key={`${theme.label}-${ti}`} className="rounded-2xl border border-neutral-200/80 bg-white p-4">
                        <p className="text-sm font-semibold text-neutral-900">{theme.label}</p>
                        <p className="mt-1 text-sm leading-6 text-neutral-700">{theme.summary}</p>
                        <p className="mt-1.5 text-[12px] font-medium text-neutral-400">
                          {theme.document_count} document{theme.document_count === 1 ? '' : 's'}
                        </p>
                        <div className="mt-3 border-t border-neutral-100 pt-3">
                          <CitationList citations={theme.citations} documentNames={documentNames} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Collapsible>
              <FindingSection title="Existing approaches" items={safeResult.common_approaches} documentNames={documentNames} notify={notify} />
              <FindingSection title="Common limitations" items={safeResult.limitations} documentNames={documentNames} notify={notify} />
              <FindingSection title="Research gaps" items={safeResult.gaps} documentNames={documentNames} notify={notify} />
              <Card>
                <CardHeader><CardTitle>All evidence ({safeResult.citations.length})</CardTitle></CardHeader>
                <CardContent>
                  <CitationList citations={safeResult.citations} documentNames={documentNames} />
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </Page>
  )
}

export default SynthesisPage
