import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { listDocuments } from '@/api/documents'
import { getErrorMessage } from '@/api/client'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import EmptyState from '@/components/ui/EmptyState'
import StatusMessage from '@/components/StatusMessage'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import Button from '@/components/primitives/Button'
import Badge from '@/components/primitives/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import { useHistoryStore } from '@/store/history'

const formatDate = function formatDate(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleString()
}

const statusVariant = function statusVariant(status: string): 'success' | 'destructive' | 'warning' | 'default' {
  const normalized = status.toLowerCase()
  if (normalized === 'ready') return 'success'
  if (normalized === 'failed') return 'destructive'
  if (normalized === 'processing' || normalized === 'uploaded') return 'warning'
  return 'default'
}

/** Workspace overview built only from real backend + workspace activity data. */
const DashboardPage = function DashboardPage(): JSX.Element {
  const navigate = useNavigate()
  const history = useHistoryStore((state) => state.entries)
  const documentsQuery = useQuery({
    queryKey: ['documents', 'dashboard'],
    queryFn: () => listDocuments(100, 0),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      const active = items.some((doc) => ['uploaded', 'processing'].includes((doc.status ?? '').toLowerCase()))
      return active ? 5000 : false
    },
  })

  const stats = useMemo(() => {
    const items = documentsQuery.data?.items ?? []
    let processing = 0
    let ready = 0
    let failed = 0
    for (const doc of items) {
      const status = (doc.status ?? '').toLowerCase()
      if (status === 'processing' || status === 'uploaded') processing += 1
      else if (status === 'ready') ready += 1
      else if (status === 'failed') failed += 1
    }
    return { total: documentsQuery.data?.total ?? items.length, processing, ready, failed }
  }, [documentsQuery.data])

  const recentDocuments = useMemo(() => {
    return (documentsQuery.data?.items ?? []).slice(0, 5)
  }, [documentsQuery.data])

  const recentActivity = useMemo(() => history.slice(0, 8), [history])

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        description="Live overview of your document workspace and research activity."
        actions={
          <Button variant="primary" size="sm" onClick={() => navigate('/documents')}>
            Upload document
          </Button>
        }
      />
      {documentsQuery.isPending && <SkeletonBlock />}
      {documentsQuery.isError && (
        <StatusMessage kind="error" title="Could not load workspace" detail={getErrorMessage(documentsQuery.error)} />
      )}
      {documentsQuery.isSuccess && (
        <>
          {/* Stat row — real counts from GET /documents */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Total documents', value: stats.total, badge: 'All items', dot: 'bg-indigo-500', bar: 'from-indigo-500 to-indigo-600' },
              { label: 'Processing', value: stats.processing, badge: 'In progress', dot: 'bg-amber-500', bar: 'from-amber-400 to-amber-500' },
              { label: 'Ready', value: stats.ready, badge: 'Searchable', dot: 'bg-green-500', bar: 'from-green-500 to-emerald-600' },
              { label: 'Failed', value: stats.failed, badge: 'Needs retry', dot: 'bg-red-500', bar: 'from-red-500 to-rose-600' },
            ].map((stat) => (
              <Card key={stat.label} className="relative overflow-hidden group hover:-translate-y-0.5 transition-transform duration-200">
                <div className={`absolute top-0 inset-x-0 h-1 bg-gradient-to-r ${stat.bar}`} />
                <CardContent className="p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <span className={`h-2 w-2 rounded-full ${stat.dot}`} aria-hidden="true" />
                      {stat.label}
                    </span>
                    <span className="rounded-full bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:text-neutral-400">
                      {stat.badge}
                    </span>
                  </div>
                  <p className="mt-3 text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight text-neutral-900 dark:text-neutral-100">
                    {stat.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
          {/* Recent documents */}
          <Card>
            <CardHeader className="border-b border-neutral-100 dark:border-neutral-800/80">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base sm:text-lg">Recent documents</CardTitle>
                  <p className="mt-0.5 text-xs sm:text-[13px] text-neutral-500">Your latest uploads and processing results.</p>
                </div>
                <Link to="/documents" className="shrink-0 rounded-lg px-3 py-1.5 text-xs sm:text-[13px] font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:hover:bg-indigo-950/60 dark:text-indigo-400">
                  Open library →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {recentDocuments.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No documents yet"
                    detail="Upload your first document to start building your knowledge workspace."
                    actionLabel="Upload document"
                    onAction={() => navigate('/documents')}
                  />
                </div>
              ) : (
                <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
                  {recentDocuments.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30">
                      <div className="min-w-0 flex-1">
                        <Link to={`/documents/${doc.id}`} className="block truncate text-sm font-semibold tracking-tight text-neutral-900 hover:text-indigo-600 hover:underline dark:text-neutral-100 dark:hover:text-indigo-400">
                          {doc.filename}
                        </Link>
                        <p className="mt-0.5 text-xs text-neutral-500">{formatDate(doc.created_at)}</p>
                      </div>
                      <Badge variant={statusVariant(doc.status ?? '')} className="shrink-0">
                        {doc.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {/* Quick actions + activity */}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="border-b border-neutral-100 dark:border-neutral-800/80">
                <CardTitle className="text-base sm:text-lg">Quick workflows</CardTitle>
                <p className="text-xs sm:text-[13px] leading-5 text-neutral-500">Jump straight into your most common workflows.</p>
              </CardHeader>
              <CardContent className="p-5 sm:p-6">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {[
                    { label: 'Upload documents', desc: 'Add PDFs, DOCX, scans', path: '/documents' },
                    { label: 'Ask AI', desc: 'Evidence-grounded Q&A', path: '/query' },
                    { label: 'Compare', desc: 'Diff versions & tables', path: '/compare' },
                    { label: 'Synthesize', desc: 'Detect research gaps', path: '/synthesis' },
                  ].map((action) => (
                    <button
                      key={action.path}
                      type="button"
                      onClick={() => navigate(action.path)}
                      className="group flex flex-col items-start rounded-xl border border-neutral-200/80 p-3.5 text-left transition-all hover:border-indigo-300 hover:bg-indigo-50/40 hover:shadow-sm dark:border-neutral-800 dark:hover:border-indigo-700 dark:hover:bg-neutral-800/60"
                    >
                      <span className="text-sm font-semibold tracking-tight text-neutral-900 group-hover:text-indigo-600 dark:text-neutral-100 dark:group-hover:text-indigo-400">
                        {action.label} →
                      </span>
                      <span className="mt-0.5 text-xs text-neutral-500">{action.desc}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="border-b border-neutral-100 dark:border-neutral-800/80">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base sm:text-lg">Recent activity</CardTitle>
                    <p className="mt-0.5 text-xs sm:text-[13px] text-neutral-500">Latest actions in your workspace.</p>
                  </div>
                  <Link to="/activity" className="shrink-0 rounded-lg px-3 py-1.5 text-xs sm:text-[13px] font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:hover:bg-indigo-950/60 dark:text-indigo-400">
                    View all →
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="p-5 sm:p-6">
                {recentActivity.length === 0 ? (
                  <EmptyState
                    title="No activity yet"
                    detail="Questions, uploads, comparisons, and syntheses you run will appear here."
                  />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {recentActivity.map((entry) => (
                      <li key={entry.id} className="rounded-xl border border-neutral-200/80 px-4 py-3 transition-colors hover:border-neutral-300 dark:border-neutral-800/80 dark:hover:border-neutral-700">
                        <p className="truncate text-sm font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">{entry.title}</p>
                        <p className="mt-1 text-xs leading-4 text-neutral-500">
                          {entry.kind} · {entry.detail} · {formatDate(entry.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </Page>
  )
}

export default DashboardPage
