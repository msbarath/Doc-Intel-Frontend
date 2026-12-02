import { useEffect, useRef, useState } from 'react'
import Button from '@/components/primitives/Button'

export interface GraphVisNode {
  readonly id: string
  readonly label: string
  readonly title?: string | undefined
  readonly value?: number | undefined
  readonly group?: string | undefined
  readonly seed?: boolean | undefined
}

export interface GraphVisEdge {
  readonly from: string
  readonly to: string
  readonly label?: string | undefined
  readonly title?: string | undefined
}

interface Props {
  readonly nodes: readonly GraphVisNode[]
  readonly edges: readonly GraphVisEdge[]
  readonly onSelectNode?: ((id: string) => void) | undefined
  readonly height?: number | undefined
}

interface VisNetwork {
  destroy: () => void
  fit: () => void
  on: (ev: string, cb: (p: unknown) => void) => void
  moveTo: (o: unknown) => void
}

const INK = '#0f172a'
const MUTED_INK = '#475569'
const EDGE_INK = '#94a3b8'


/**
 * Image-grade knowledge-graph canvas powered by vis-network physics.
 * Layout is deterministic (randomSeed fixed) and derived entirely from the
 * real backend neighborhood — no synthetic positions. Node size scales with
 * mention count, color encodes entity type, edges carry relation labels.
 */
const GraphVisualization = function GraphVisualization({
  nodes,
  edges,
  onSelectNode,
  height = 420,
}: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const networkRef = useRef<VisNetwork | null>(null)
  const onSelectRef = useRef<Props['onSelectNode']>(onSelectNode)
  onSelectRef.current = onSelectNode
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const ink = INK
  const mutedInk = MUTED_INK
  const edgeInk = EDGE_INK

  useEffect(() => {
    let cancelled = false
    let network: VisNetwork | null = null
    setReady(false)
    setFailed(null)
    void (async () => {
      try {
        const mod = (await import('vis-network/standalone')) as unknown as Record<
          string,
          unknown
        >
        const NetworkCtor = mod['Network'] as new (
          container: HTMLElement,
          data: unknown,
          options: unknown,
        ) => VisNetwork
        const DataSetCtor = mod['DataSet'] as new (items: unknown[]) => unknown
        if (typeof NetworkCtor !== 'function' || typeof DataSetCtor !== 'function' || containerRef.current == null) {
          throw new Error('graph engine unavailable')
        }
        const palette: Record<string, string> = {
          person: '#4f46e5',
          organization: '#0e7490',
          location: '#15803d',
          product: '#a21caf',
          event: '#b45309',
          concept: '#475569',
          other: '#64748b',
          metric: '#0f766e',
        }
        const visNodes = nodes.map((n) => ({
          id: n.id,
          label: n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label,
          title: n.title ?? `${n.label}${n.group != null ? ` · ${n.group}` : ''}`,
          value: Math.max(1, Math.min(12, n.value ?? 1)),
          group: n.group ?? 'other',
          color: n.seed === true ? '#4f46e5' : (palette[n.group ?? 'other'] ?? '#64748b'),
          font: { color: ink, size: 13 },
        }))
        const visEdges = edges.map((e, i) => ({
          id: `e${i}`,
          from: e.from,
          to: e.to,
          label: (e.label ?? '').length > 22 ? `${(e.label ?? '').slice(0, 21)}…` : (e.label ?? ''),
          title: e.title ?? e.label ?? '',
          arrows: 'to',
          font: { size: 10, color: mutedInk },
          color: { color: edgeInk },
        }))
        const data = {
          nodes: new DataSetCtor(visNodes),
          edges: new DataSetCtor(visEdges),
        }
        const options = {
          autoResize: true,
          height: `${height}px`,
          width: '100%',
          layout: { randomSeed: 42, improvedLayout: true },
          physics: {
            enabled: true,
            stabilization: { enabled: true, iterations: 250, updateInterval: 25 },
            barnesHut: { gravitationalConstant: -12000, springLength: 140, springConstant: 0.04 },
          },
          interaction: { hover: true, tooltipDelay: 150, navigationButtons: false, keyboard: true },
          nodes: { shape: 'dot', scaling: { min: 8, max: 28 }, borderWidth: 2 },
          edges: { smooth: { type: 'dynamic' }, width: 1.2 },
        }
        if (cancelled || containerRef.current == null) return
        network = new NetworkCtor(containerRef.current, data, options)
        network.on('click', (params: unknown) => {
          const p = params as { nodes?: readonly unknown[] }
          const hit: unknown = Array.isArray(p.nodes) ? p.nodes[0] : undefined
          if (typeof hit === 'string' && hit.length > 0) onSelectRef.current?.(hit)
        })
        networkRef.current = network
        setReady(true)
      } catch (err: unknown) {
        if (!cancelled) setFailed(err instanceof Error ? err.message : 'Graph engine failed to load')
      }
    })()
    return () => {
      cancelled = true
      try {
        network?.destroy()
      } catch {
        // ignore teardown races
      }
      networkRef.current = null
    }
  }, [nodes, edges, height, ink, mutedInk, edgeInk])

  const exportPNG = (): void => {
    const canvas = containerRef.current?.querySelector('canvas')
    if (canvas == null) return
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = 'knowledge-graph.png'
    a.click()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="default"
          onClick={() => {
            networkRef.current?.moveTo({ scale: 1.4 })
          }}
        >
          Zoom in
        </Button>
        <Button
          size="sm"
          variant="default"
          onClick={() => {
            networkRef.current?.moveTo({ scale: 0.7 })
          }}
        >
          Zoom out
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            networkRef.current?.fit()
          }}
        >
          Fit view
        </Button>
        <Button size="sm" variant="ghost" onClick={exportPNG} disabled={!ready}>
          Export PNG
        </Button>
        <span className="w-full text-xs leading-5 text-neutral-400 sm:w-auto sm:flex-1 sm:text-right">
          {failed != null ? `Graph engine: ${failed}` : ready ? 'Drag to pan · scroll to zoom · click a node' : 'Stabilizing layout…'}
        </span>
      </div>
      <div
        ref={containerRef}
        role="img"
        aria-label="Entity neighborhood graph"
        className="w-full rounded-2xl border border-neutral-200/90 bg-white shadow-inner dark:border-neutral-700/60 dark:bg-neutral-900"
        style={{ height }}
      />
      <ul className="sr-only">
        {nodes.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => onSelectNode?.(n.id)}>
              {n.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default GraphVisualization
