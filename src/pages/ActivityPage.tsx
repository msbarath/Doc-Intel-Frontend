import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import EmptyState from '@/components/ui/EmptyState'
import StatusMessage from '@/components/StatusMessage'
import Button from '@/components/primitives/Button'
import { Card, CardContent } from '@/components/primitives/Card'
import { useHistoryStore, type HistoryEntry } from '@/store/history'
import { useUiStore } from '@/store/ui'
import { getErrorMessage } from '@/api/client'

const KIND_FILTERS: readonly { readonly value: HistoryEntry['kind'] | 'all'; readonly label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'question', label: 'Questions' },
  { value: 'upload', label: 'Uploads' },
  { value: 'comparison', label: 'Comparisons' },
  { value: 'synthesis', label: 'Synthesis' },
  { value: 'graph', label: 'Graph' },
]

const formatActivityDate = function formatActivityDate(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

/** Workspace activity from the server database — newest first. */
const ActivityPage = function ActivityPage(): JSX.Element {
  const navigate = useNavigate()
  const entries = useHistoryStore((state) => state.entries)
  const hydrated = useHistoryStore((state) => state.hydrated)
  const hydrate = useHistoryStore((state) => state.hydrate)
  const clear = useHistoryStore((state) => state.clear)
  const remove = useHistoryStore((state) => state.remove)
  const confirm = useUiStore((state) => state.confirm)
  const notify = useUiStore((state) => state.notify)
  const [filter, setFilter] = useState<HistoryEntry['kind'] | 'all'>('all')

  useEffect(() => {
    if (!hydrated) {
      void hydrate()
    }
  }, [hydrated, hydrate])

  const visible = filter === 'all' ? entries : entries.filter((entry) => entry.kind === filter)

  const handleClear = (): void => {
    void confirm({
      title: 'Clear activity history?',
      detail: 'This removes your workspace activity from the server database. It does not delete documents or other server data.',
      confirmLabel: 'Clear history',
      tone: 'default',
    }).then((confirmed) => {
      if (!confirmed) return
      void clear()
        .then(() => {
          notify({ kind: 'success', title: 'Activity history cleared.' })
        })
        .catch((err: unknown) => {
          notify({
            kind: 'error',
            title: 'Could not clear history',
            detail: getErrorMessage(err),
          })
        })
      })
      .catch(() => {
        notify({ kind: 'error', title: 'Could not clear history', detail: 'Please try again.' })
      })
  }

  const reopen = (entry: HistoryEntry): void => {
    if (entry.kind === 'question') {
      void navigate('/query', { state: { question: entry.title } })
      return
    }
    if (entry.kind === 'upload') {
      void navigate('/documents')
      return
    }
    if (entry.kind === 'comparison') {
      void navigate('/compare')
      return
    }
    if (entry.kind === 'synthesis') {
      void navigate('/synthesis')
      return
    }
    void navigate('/graph')
  }

  return (
    <Page>
      <PageHeader
        title="Activity"
        description="Your recent work — questions, uploads, comparisons, syntheses, and graph extractions, stored in your workspace database."
        actions={
          entries.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={handleClear}>
              Clear history
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter activity">
        {KIND_FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => {
              setFilter(option.value)
            }}
            className={`rounded-full border px-4 py-1.5 text-[13px] font-semibold tracking-tight transition-all ${
              filter === option.value
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                : 'border-neutral-200/80 bg-white text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50 hover:shadow-sm'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {!hydrated ? (
        <StatusMessage kind="loading" title="Loading activity…" />
      ) : visible.length === 0 ? (
        <EmptyState
          title={entries.length === 0 ? 'No activity yet' : 'Nothing matches this filter'}
          detail={
            entries.length === 0
              ? 'Run a question, upload a document, or generate a comparison and it will show up here.'
              : 'Try a different filter to see more of your history.'
          }
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <ul className="divide-y divide-neutral-100">
              {visible.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold tracking-tight text-neutral-900">{entry.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-neutral-600">
                        {entry.kind}
                      </span>
                      {entry.detail != null && entry.detail.length > 0 && (
                        <span className="text-[13px] text-neutral-500">{entry.detail}</span>
                      )}
                      <span className="ml-auto text-[12px] text-neutral-400">{formatActivityDate(entry.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        reopen(entry)
                      }}
                      className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete activity: ${entry.title}`}
                      onClick={() => {
                        remove(entry.id)
                      }}
                      className="rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </Page>
  )
}

export default ActivityPage
