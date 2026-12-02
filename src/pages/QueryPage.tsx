import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import EmptyState from '@/components/ui/EmptyState'
import StatusMessage from '@/components/StatusMessage'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import CitationList from '@/components/citations/CitationList'
import AnswerBlock from '@/components/citations/AnswerBlock'
import { getErrorMessage } from '@/api/client'
import { askQuestion, getAIStatus } from '@/api/query'
import { listDocuments } from '@/api/documents'
import type { ApiQueryResponse } from '@/api/types'
import { useUiStore } from '@/store/ui'
import { useHistoryStore } from '@/store/history'

interface AskedQuestion {
  readonly question: string
  readonly scope: readonly string[]
  readonly response: ApiQueryResponse
}

const isRefusal = function isRefusal(response: ApiQueryResponse): boolean {
  const citations = response.citations ?? []
  return (
    (citations.length === 0 && response.confidence === 0) ||
    response.answer.toLowerCase().includes("don't have enough information")
  )
}

/** Research workspace: scoped grounded Q&A with evidence, history, and copy. */
const QueryPage = function QueryPage(): JSX.Element {
  const location = useLocation()
  const navigate = useNavigate()
  const notify = useUiStore((state) => state.notify)
  const recordHistory = useHistoryStore((state) => state.record)
  const questionEntries = useHistoryStore((state) => state.entries)
  const questionHistory = useMemo(
    () => questionEntries.filter((e) => e.kind === 'question'),
    [questionEntries],
  )

  const [question, setQuestion] = useState('')
  const [scope, setScope] = useState<'all' | 'selected'>('all')
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([])
  // Sensible defaults provided; user can adjust Top K (1-50) and Top N (1-20).
  const [topKRaw, setTopKRaw] = useState('8')
  const [topNRaw, setTopNRaw] = useState('4')
  const [asked, setAsked] = useState<AskedQuestion | null>(null)
  const [lastPayload, setLastPayload] = useState<{
    text: string
    ids: readonly string[]
    topK: number
    topN: number
  } | null>(null)

  // Reopened from Activity: prefill the question, then clear the state so a
  // second Activity -> Research navigation with a new question is honored.
  useEffect(() => {
    const incoming = (location.state as { question?: unknown } | null)?.question
    if (typeof incoming === 'string' && incoming.trim().length > 0) {
      setQuestion(incoming)
      void navigate(location.pathname, { replace: true })
    }
  }, [location.state, location.pathname, navigate])

  const documentsQuery = useQuery({
    queryKey: ['documents', 'query-scope'],
    queryFn: () => listDocuments(100, 0),
    // Keep the scope list live while any document is still processing.
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      const active = items.some((doc) => ['uploaded', 'processing'].includes((doc.status ?? '').toLowerCase()))
      return active ? 5000 : false
    },
  })

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: () => getAIStatus(),
    staleTime: 60000,
  })

  const documentNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const doc of documentsQuery.data?.items ?? []) {
      map.set(doc.id, doc.filename)
    }
    if (asked != null) {
      const citations = asked.response.citations ?? []
      for (const citation of citations) {
        if (!map.has(citation.document_id)) {
          map.set(citation.document_id, `Document ${citation.document_id.slice(0, 8)}…`)
        }
      }
    }
    return map
  }, [documentsQuery.data, asked])

  const readyDocs = useMemo(() => {
    return (documentsQuery.data?.items ?? []).filter(
      (doc) => (doc.status ?? '').toLowerCase() === 'ready',
    )
  }, [documentsQuery.data])

  const askMutation = useMutation({
    mutationFn: (payload: { text: string; ids: readonly string[]; topK: number; topN: number }) =>
      askQuestion({
        question: payload.text,
        documentIds: payload.ids.length > 0 ? payload.ids : undefined,
        topK: payload.topK,
        topN: payload.topN,
      }),
    onSuccess: (response, payload) => {
      setAsked({ question: payload.text, scope: payload.ids, response })
      setLastPayload(payload)
      const citations = response.citations ?? []
      const confidence = typeof response.confidence === 'number' ? response.confidence.toFixed(2) : '—'
      recordHistory({
        kind: 'question',
        // Full text (rail truncates visually) so entries can be re-run.
        title: payload.text,
        detail: `${citations.length} citation${citations.length === 1 ? '' : 's'} · confidence ${confidence}`,
      })
    },
    onError: (err: unknown) => {
      notify({ kind: 'error', title: 'Question failed', detail: getErrorMessage(err) })
    },
  })

  const parsedTopK = Number(topKRaw)
  const parsedTopN = Number(topNRaw)
  const topKValid = topKRaw.trim().length > 0 && Number.isInteger(parsedTopK) && parsedTopK >= 1 && parsedTopK <= 50
  const topNValid = topNRaw.trim().length > 0 && Number.isInteger(parsedTopN) && parsedTopN >= 1 && parsedTopN <= 20
  const retrievalValid = topKValid && topNValid

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const trimmed = question.trim()
    if (trimmed.length < 3 || askMutation.isPending) return
    if (!retrievalValid) {
      notify({ kind: 'error', title: 'Enter retrieval options', detail: 'Type Top K (1–50) and Top N (1–20) — no defaults are applied.' })
      return
    }
    if (scope === 'selected' && selectedIds.length === 0) {
      notify({ kind: 'error', title: 'No documents selected', detail: 'Select at least one document or switch scope to all documents.' })
      return
    }
    askMutation.mutate({ text: trimmed, ids: scope === 'selected' ? selectedIds : [], topK: parsedTopK, topN: parsedTopN })
  }

  const handleRegenerate = (): void => {
    if (lastPayload == null || askMutation.isPending) return
    setAsked(null)
    askMutation.mutate(lastPayload)
  }

  const handleRerun = (text: string): void => {
    if (askMutation.isPending) return
    const trimmed = text.trim()
    if (trimmed.length < 3) {
      notify({ kind: 'error', title: 'Question too short', detail: 'History entries need at least 3 characters to re-run.' })
      return
    }
    if (!retrievalValid) {
      notify({ kind: 'error', title: 'Enter retrieval options', detail: 'Type Top K (1–50) and Top N (1–20) before re-running.' })
      return
    }
    // Preserve the current scope (and its document selection) instead of
    // silently resetting to all documents: a re-run answers the old
    // question against the scope the user is actually looking at.
    setQuestion(trimmed)
    setAsked(null)
    askMutation.mutate({ text: trimmed, ids: scope === 'selected' ? selectedIds : [], topK: parsedTopK, topN: parsedTopN })
  }

  const scrollToEvidence = (index: number): void => {
    document.getElementById(`evidence-${index}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const toggleDoc = (docId: string): void => {
    setSelectedIds((prev) => (prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]))
  }

  const copyAnswer = (): void => {
    if (asked == null) return
    const lines = [
      `Q: ${asked.question}`,
      '',
      asked.response.answer,
      '',
      ...asked.response.citations.map((c, i) => `[${i + 1}] ${documentNames.get(c.document_id) ?? c.document_id} — p.${c.page_number ?? '—'}${c.section ? ` ${c.section}` : ''}`),
    ]
    try {
      const clipboard = navigator.clipboard
      if (clipboard == null || typeof clipboard.writeText !== 'function') {
        notify({ kind: 'error', title: 'Copy failed', detail: 'Clipboard is unavailable in this browser context.' })
        return
      }
      void clipboard
        .writeText(lines.join('\n'))
        .then(() => {
          notify({ kind: 'success', title: 'Answer copied to clipboard.' })
        })
        .catch(() => {
          notify({ kind: 'error', title: 'Copy failed', detail: 'Your browser blocked clipboard access.' })
        })
    } catch {
      notify({ kind: 'error', title: 'Copy failed', detail: 'Clipboard is unavailable.' })
    }
  }

  const response = asked?.response ?? null
  const citations = response?.citations ?? []
  const citationCount = citations.length

  return (
    <Page>
      <PageHeader
        title="Research"
        description="Grounded answers from your documents — every claim carries inspectable evidence, or you get an honest refusal."
        actions={
          asked != null ? (
            <>
              <Button variant="default" size="sm" loading={askMutation.isPending} onClick={handleRegenerate}>
                Regenerate
              </Button>
              <Button variant="default" size="sm" onClick={() => setAsked(null)}>
                Clear answer
              </Button>
            </>
          ) : undefined
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        {/* Ask panel */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <p className="eyebrow">Ask</p>
              <CardTitle className="text-base">Question</CardTitle>
              {aiStatusQuery.isSuccess && (
                <p
                  className={`mt-1 text-[13px] leading-5 ${
                    aiStatusQuery.data.llm_configured ? 'text-green-600' : 'text-amber-600'
                  }`}
                >
                  {aiStatusQuery.data.llm_configured
                    ? `AI ready: ${aiStatusQuery.data.llm_provider}/${aiStatusQuery.data.llm_model} · ${aiStatusQuery.data.embeddings_backend} (${aiStatusQuery.data.embeddings_dimension}d)`
                    : 'AI key not set (LLM__API_KEY): answers will honestly refuse until you add a key. Retrieval + citations still work.'}
                </p>
              )}
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                <div className="field-stack">
                  <label htmlFor="query-question" className="field-label">
                    Research question
                  </label>
                  <textarea
                    id="query-question"
                    value={question}
                    onChange={(event) => {
                      setQuestion(event.target.value)
                    }}
                    placeholder="What are the major limitations of the approaches used in these papers?"
                    rows={4}
                    className="textarea-elegant"
                  />
                </div>
                {/* Scope */}
                <fieldset>
                  <legend className="field-label mb-2">Evidence scope</legend>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Document scope">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={scope === 'all'}
                      onClick={() => {
                        setScope('all')
                      }}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold tracking-tight transition-all ${
                        scope === 'all'
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                          : 'border-neutral-200/90 bg-white text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-surface dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      All documents
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={scope === 'selected'}
                      onClick={() => {
                        setScope('selected')
                      }}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold tracking-tight transition-all ${
                        scope === 'selected'
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                          : 'border-neutral-200/90 bg-white text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-surface dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      Selected documents{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                    </button>
                  </div>
                </fieldset>
                {scope === 'selected' && (
                  <div className="max-h-56 overflow-auto rounded-xl border border-neutral-200/90 bg-neutral-50/50 p-2 dark:border-neutral-800 dark:bg-neutral-900/40">
                    {documentsQuery.isPending && <SkeletonBlock />}
                    {documentsQuery.isError && (
                      <StatusMessage
                        kind="error"
                        title="Could not load documents"
                        detail={getErrorMessage(documentsQuery.error)}
                      />
                    )}
                    {documentsQuery.isSuccess && readyDocs.length === 0 && (
                      <p className="p-3 text-xs text-neutral-500">No ready documents yet. Process documents first.</p>
                    )}
                    {readyDocs.map((doc) => (
                      <label key={doc.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-xs transition-colors hover:bg-white dark:hover:bg-neutral-800">
                        <input type="checkbox" checked={selectedIds.includes(doc.id)} onChange={() => toggleDoc(doc.id)} className="h-4 w-4 rounded accent-indigo-600" />
                        <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">{doc.filename}</span>
                      </label>
                    ))}
                  </div>
                )}
                {/* Retrieval options — no defaults: user must type both values. */}
                <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/80 p-4 dark:border-neutral-800 dark:bg-neutral-900/50">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="field-stack w-28 sm:w-32">
                      <label htmlFor="query-topk" className="field-label">
                        Top K *
                      </label>
                      <input
                        id="query-topk"
                        type="number"
                        min={1}
                        max={50}
                        required
                        value={topKRaw}
                        placeholder="e.g. 8"
                        onChange={(event) => {
                          setTopKRaw(event.target.value)
                        }}
                        className="input-elegant"
                        aria-invalid={topKRaw.length > 0 && !topKValid}
                      />
                      {topKRaw.length > 0 && !topKValid && (
                        <span className="text-[11px] text-red-600">Enter 1–50.</span>
                      )}
                    </div>
                    <div className="field-stack w-28 sm:w-32">
                      <label htmlFor="query-topn" className="field-label">
                        Top N *
                      </label>
                      <input
                        id="query-topn"
                        type="number"
                        min={1}
                        max={20}
                        required
                        value={topNRaw}
                        placeholder="e.g. 4"
                        onChange={(event) => {
                          setTopNRaw(event.target.value)
                        }}
                        className="input-elegant"
                        aria-invalid={topNRaw.length > 0 && !topNValid}
                      />
                      {topNRaw.length > 0 && !topNValid && (
                        <span className="text-[11px] text-red-600">Enter 1–20.</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 pt-6 text-xs text-neutral-500">
                      Retrieve Top K passages (1–50) from vector search, then rerank to Top N (1–20) for the final synthesis.
                    </div>
                  </div>
                </div>
                <div>
                  <Button type="submit" variant="primary" size="md" loading={askMutation.isPending} disabled={question.trim().length < 3 || !retrievalValid} className="px-7">
                    {askMutation.isPending ? 'Searching evidence…' : 'Ask'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
          {/* Answer */}
          <div className="mt-6">
            {askMutation.isPending && <StatusMessage kind="loading" title="Searching evidence and drafting answer…" />}
            {askMutation.isError && (
              <StatusMessage kind="error" title="Question failed" detail={getErrorMessage(askMutation.error)} />
            )}
            {response == null && !askMutation.isPending && (
              <EmptyState title="No question yet" detail="Ask about your documents. Answers cite the exact passages they rely on." />
            )}
            {response != null && (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base">Answer</CardTitle>
                      {asked != null && (
                        <p className="mt-1 text-[13px] text-neutral-500">
                          {asked.scope.length > 0
                            ? `Based on ${asked.scope.length} selected document${asked.scope.length === 1 ? '' : 's'}.`
                            : 'Based on all documents.'}
                        </p>
                      )}
                    </div>
                    <Button variant="ghost" size="sm" onClick={copyAnswer}>
                      Copy answer
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {isRefusal(response) ? (
                    <StatusMessage
                      kind="empty"
                      title="Not enough evidence"
                      detail="The corpus has nothing relevant to answer this. Try rephrasing, selecting different documents, or raising Top K."
                    />
                  ) : typeof response.answer === 'string' ? (
                    <AnswerBlock text={response.answer} onCitationClick={scrollToEvidence} />
                  ) : (
                    <StatusMessage kind="error" title="Invalid answer payload" detail="The server returned an unreadable answer. Please try again." />
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-neutral-100 pt-4 text-[13px] text-neutral-500">
                    <span>
                      Evidence support: <strong className="font-semibold text-neutral-900">{typeof response.confidence === 'number' ? response.confidence.toFixed(2) : '—'}</strong>
                    </span>
                    <span>
                      Model: <strong className="font-semibold text-neutral-900">{response.model}</strong>
                    </span>
                    <span>
                      {citationCount} citation{citationCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
        {/* Evidence + history rail */}
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Evidence</CardTitle>
              <p className="text-[13px] leading-5 text-neutral-500">Cited passages for the current answer.</p>
            </CardHeader>
            <CardContent>
              {response == null ? (
                <p className="text-sm leading-6 text-neutral-500">Cited passages appear here after you ask.</p>
              ) : (
                <CitationList citations={citations} documentNames={documentNames} />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent questions</CardTitle>
            </CardHeader>
            <CardContent>
              {questionHistory.length === 0 ? (
                <p className="text-sm leading-6 text-neutral-500">Questions you ask are listed here.</p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {questionHistory.slice(0, 6).map((entry) => (
                    <li key={entry.id} className="rounded-xl border border-neutral-200/80 px-4 py-3 transition-colors hover:border-neutral-300">
                      <p className="truncate text-sm font-semibold tracking-tight text-neutral-900" title={entry.title}>{entry.title}</p>
                      <p className="mt-1 text-xs leading-4 text-neutral-500">{entry.detail}</p>
                      <button
                        type="button"
                        disabled={askMutation.isPending || !retrievalValid}
                        onClick={() => {
                          handleRerun(entry.title)
                        }}
                        title={!retrievalValid ? 'Enter Top K and Top N first' : undefined}
                        className="mt-1.5 text-[13px] font-semibold text-indigo-600 hover:underline disabled:opacity-50"
                      >
                        Re-run →
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Page>
  )
}

export default QueryPage
