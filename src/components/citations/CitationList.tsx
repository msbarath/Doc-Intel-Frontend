import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ApiCitation } from '@/api/types'

interface CitationListProps {
  readonly citations: readonly ApiCitation[]
  readonly documentNames: ReadonlyMap<string, string>
  readonly emptyTitle?: string
  readonly emptyDetail?: string
}

/** Resolve a document display name from the id, falling back to a short id. */
const docDisplayName = function docDisplayName(
  documentId: string,
  documentNames: ReadonlyMap<string, string>,
): string {
  return documentNames.get(documentId) ?? `Document ${documentId.slice(0, 8)}…`
}

/** First-class citation card: source, page, section, quote, open-document link. */
const CitationCard = function CitationCard({
  citation,
  index,
  documentNames,
}: {
  readonly citation: ApiCitation
  readonly index: number
  readonly documentNames: ReadonlyMap<string, string>
}): JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const name = docDisplayName(citation.document_id, documentNames)
  const rawQuote = citation.quote ?? ''
  const quote = expanded || rawQuote.length <= 280 ? rawQuote : `${rawQuote.slice(0, 280)}…`
  return (
    <li
      id={`evidence-${index}`}
      className="scroll-mt-24 rounded-xl border border-neutral-200/80 bg-white p-4 shadow-sm transition-all hover:border-neutral-300 dark:border-neutral-800 dark:bg-surface"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {index}
          </span>
          <span className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">{name}</span>
        </div>
        <Link
          to={`/documents/${citation.document_id}?chunk=${citation.chunk_id}`}
          className="shrink-0 text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-700 hover:underline dark:text-indigo-400"
        >
          View source →
        </Link>
      </div>
      <p className="mt-1.5 text-[11px] font-medium text-neutral-500">
        Page {citation.page_number ?? '—'}
        {citation.section != null && citation.section.length > 0 ? ` · ${citation.section}` : ''}
      </p>
      <div className="mt-2.5 rounded-lg border border-neutral-100 bg-neutral-50/70 p-3 text-xs leading-relaxed text-neutral-700 dark:border-neutral-800/60 dark:bg-neutral-900/50 dark:text-neutral-300">
        <p className="whitespace-pre-wrap italic">"{quote}"</p>
      </div>
      {rawQuote.length > 280 && (
        <button
          type="button"
          onClick={() => {
            setExpanded(!expanded)
          }}
          className="mt-2 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {expanded ? 'Show less' : 'Read full excerpt'}
        </button>
      )}
    </li>
  )
}

/** Ordered evidence list with document names resolved from the library. */
const CitationList = function CitationList({ citations, documentNames, emptyTitle, emptyDetail }: CitationListProps): JSX.Element {
  if (citations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300/80 bg-neutral-50/50 p-6 text-center dark:border-neutral-800 dark:bg-neutral-900/30">
        <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{emptyTitle ?? 'No evidence cited'}</p>
        <p className="mt-1 text-xs text-neutral-500">{emptyDetail ?? 'The corpus had nothing relevant to cite.'}</p>
      </div>
    )
  }
  return (
    <ol className="flex flex-col gap-3">
      {citations.map((citation, i) => (
        <CitationCard key={`${citation.chunk_id}-${i}`} citation={citation} index={i + 1} documentNames={documentNames} />
      ))}
    </ol>
  )
}

export default CitationList
