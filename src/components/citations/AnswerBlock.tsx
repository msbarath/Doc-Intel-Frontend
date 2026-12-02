import { Fragment, useMemo } from 'react'

interface AnswerBlockProps {
  readonly text: string
  readonly onCitationClick?: ((index: number) => void) | undefined
}

/** Render one inline chunk: bold, code, and [n] citation links. */
const renderInline = function renderInline(
  text: string,
  keyPrefix: string,
  onCitationClick: ((index: number) => void) | undefined,
): JSX.Element {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g)
  return (
    <>
      {parts.map((part, i) => {
        const key = `${keyPrefix}-${i}`
        const bold = /^\*\*([^*]+)\*\*$/.exec(part)
        if (bold?.[1] != null) {
          return (
            <strong key={key} className="font-semibold text-neutral-900 dark:text-neutral-100">
              {bold[1]}
            </strong>
          )
        }
        const code = /^`([^`]+)`$/.exec(part)
        if (code?.[1] != null) {
          return (
            <code
              key={key}
              className="rounded bg-neutral-100 dark:bg-neutral-800 px-1 py-0.5 font-mono text-[13px] text-neutral-800 dark:text-neutral-200"
            >
              {code[1]}
            </code>
          )
        }
        const cite = /^\[(\d+)\]$/.exec(part)
        if (cite?.[1] != null) {
          const index = Number(cite[1])
          return onCitationClick != null ? (
            <button
              key={key}
              type="button"
              onClick={() => {
                onCitationClick(index)
              }}
              aria-label={`Open evidence ${index}`}
              className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-100 px-1.5 align-super text-[11px] font-bold text-indigo-700 transition-colors hover:bg-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-indigo-950 dark:text-indigo-300 dark:hover:bg-indigo-900"
            >
              {index}
            </button>
          ) : (
            <sup key={key} className="font-semibold text-indigo-700 dark:text-indigo-400">
              [{index}]
            </sup>
          )
        }
        return <Fragment key={key}>{part}</Fragment>
      })}
    </>
  )
}

/**
 * Restrained rich-text renderer for AI answers: headings, paragraphs,
 * bullets, numbered lists, and [n] evidence links. No dependency, no HTML.
 */
const AnswerBlock = function AnswerBlock({ text, onCitationClick }: AnswerBlockProps): JSX.Element {
  const blocks = useMemo(() => {
    // Defensive: a malformed payload must render empty, never throw in split.
    const lines = typeof text === 'string' ? text.split('\n') : []
    const out: { kind: 'h' | 'p' | 'ul' | 'ol'; lines: string[] }[] = []
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed.length === 0) continue
      const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed)
      if (heading?.[2] != null) {
        out.push({ kind: 'h', lines: [heading[2]] })
        continue
      }
      const bullet = /^[-*•]\s+(.*)$/.exec(trimmed)
      if (bullet?.[1] != null) {
        const last = out[out.length - 1]
        if (last != null && last.kind === 'ul') last.lines.push(bullet[1])
        else out.push({ kind: 'ul', lines: [bullet[1]] })
        continue
      }
      const ordered = /^\d+[.)]\s+(.*)$/.exec(trimmed)
      if (ordered?.[1] != null) {
        const last = out[out.length - 1]
        if (last != null && last.kind === 'ol') last.lines.push(ordered[1])
        else out.push({ kind: 'ol', lines: [ordered[1]] })
        continue
      }
      const last = out[out.length - 1]
      if (last != null && last.kind === 'p') last.lines.push(trimmed)
      else out.push({ kind: 'p', lines: [trimmed] })
    }
    return out
  }, [text])

  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
      {blocks.map((block, bi) => {
        if (block.kind === 'h') {
          return (
            <h4 key={bi} className="pt-1 text-[15px] font-semibold text-neutral-900 dark:text-neutral-100">
              {renderInline(block.lines[0] ?? '', `h-${bi}`, onCitationClick)}
            </h4>
          )
        }
        if (block.kind === 'ul') {
          return (
            <ul key={`u-${bi}`} className="flex list-disc flex-col gap-1.5 pl-5 marker:text-neutral-400">
              {block.lines.map((item, ii) => (
                <li key={`u-${bi}-${ii}-${item.slice(0, 24)}`}>{renderInline(item, `u-${bi}-${ii}`, onCitationClick)}</li>
              ))}
            </ul>
          )
        }
        if (block.kind === 'ol') {
          return (
            <ol key={`o-${bi}`} className="flex list-decimal flex-col gap-1.5 pl-5 marker:text-neutral-400">
              {block.lines.map((item, ii) => (
                <li key={`o-${bi}-${ii}-${item.slice(0, 24)}`}>{renderInline(item, `o-${bi}-${ii}`, onCitationClick)}</li>
              ))}
            </ol>
          )
        }
        return (
          <p key={bi}>{renderInline(block.lines.join(' '), `p-${bi}`, onCitationClick)}</p>
        )
      })}
    </div>
  )
}

export default AnswerBlock
