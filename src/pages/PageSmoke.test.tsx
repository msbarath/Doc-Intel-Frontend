import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@testing-library/jest-dom/vitest'
import { listDocuments } from '@/api/documents'
import { extractGraph, getNeighborhood, listRelations, searchEntities } from '@/api/graph'
import { askQuestion } from '@/api/query'
import { compareDocuments, diffDocuments } from '@/api/compare'
import { synthesizeGaps } from '@/api/synthesis'
import DashboardPage from '@/pages/DashboardPage'
import DocumentsPage from '@/pages/DocumentsPage'
import DocumentDetailsPage from '@/pages/DocumentDetailsPage'
import QueryPage from '@/pages/QueryPage'
import ComparePage from '@/pages/ComparePage'
import GraphPage from '@/pages/GraphPage'
import SynthesisPage from '@/pages/SynthesisPage'
import ActivityPage from '@/pages/ActivityPage'
import SettingsPage from '@/pages/SettingsPage'

vi.mock('@/api/documents', () => ({
  listDocuments: vi.fn(() => new Promise<never>(() => {})),
  getDocument: vi.fn(() => new Promise<never>(() => {})),
  getDocumentStatus: vi.fn(() => new Promise<never>(() => {})),
  listChunks: vi.fn(() => new Promise<never>(() => {})),
  processDocument: vi.fn(() => new Promise<never>(() => {})),
  uploadDocument: vi.fn(() => new Promise<never>(() => {})),
  validateFile: vi.fn(() => null),
  SUPPORTED_EXTENSIONS: ['pdf', 'docx'],
  MAX_UPLOAD_BYTES: 50 * 1024 * 1024,
}))

vi.mock('@/api/graph', () => ({
  extractGraph: vi.fn(() => new Promise<never>(() => {})),
  searchEntities: vi.fn(() => new Promise<never>(() => {})),
  listRelations: vi.fn(() => new Promise<never>(() => {})),
  getNeighborhood: vi.fn(() => new Promise<never>(() => {})),
}))

vi.mock('@/api/query', () => ({
  askQuestion: vi.fn(() => new Promise<never>(() => {})),
}))

vi.mock('@/api/compare', () => ({
  compareDocuments: vi.fn(() => new Promise<never>(() => {})),
  diffDocuments: vi.fn(() => new Promise<never>(() => {})),
}))

vi.mock('@/api/synthesis', () => ({
  synthesizeGaps: vi.fn(() => new Promise<never>(() => {})),
}))

vi.mock('@/api/activity', () => ({
  listActivity: vi.fn(() => Promise.resolve({ items: [], total: 0 })),
  recordActivity: vi.fn((entry: Record<string, unknown>) =>
    Promise.resolve({
      id: 'server-1',
      kind: entry['kind'],
      title: entry['title'],
      detail: entry['detail'],
      created_at: '2026-09-24T00:00:00Z',
    }),
  ),
  deleteActivity: vi.fn(() => Promise.resolve()),
  clearActivity: vi.fn(() => Promise.resolve()),
}))

vi.mock('@/api/preferences', () => ({
  getPreferences: vi.fn(() => Promise.resolve({ theme: 'light', sidebar_collapsed: false })),
  updatePreferences: vi.fn(() => Promise.resolve({ theme: 'light', sidebar_collapsed: false })),
}))

vi.mock('@/api/auth', () => ({
  login: vi.fn(() => new Promise<never>(() => {})),
  register: vi.fn(() => new Promise<never>(() => {})),
  logout: vi.fn(() => new Promise<never>(() => {})),
  fetchMe: vi.fn(() => new Promise<never>(() => {})),
  forgotPassword: vi.fn(() => new Promise<never>(() => {})),
  resetPassword: vi.fn(() => new Promise<never>(() => {})),
  changePassword: vi.fn(() => new Promise<never>(() => {})),
  listSessions: vi.fn(() => Promise.resolve({ items: [] })),
  revokeSession: vi.fn(() => new Promise<never>(() => {})),
  revokeOtherSessions: vi.fn(() => new Promise<never>(() => {})),
  getOAuthStatus: vi.fn(() => Promise.resolve({ google_enabled: false })),
  startGoogleSignIn: vi.fn(() => new Promise<never>(() => {})),
}))

vi.mock('@/api/client', () => ({
  default: { get: vi.fn(() => new Promise<never>(() => {})) },
  getErrorMessage: vi.fn(() => 'mock error'),
}))

const renderPage = function renderPage(element: JSX.Element, path = '/'): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/documents/:id" element={element} />
          <Route path="*" element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Every workspace page must mount without throwing (loading skeletons count). */
describe('workspace pages render without crashing', () => {
  it.each([
    ['dashboard', <DashboardPage key="dashboard" />, 'Dashboard', '/'],
    ['documents', <DocumentsPage key="documents" />, 'Documents', '/documents'],
    ['details', <DocumentDetailsPage key="details" />, 'Document', '/documents/doc-1'],
    ['research', <QueryPage key="research" />, 'Research', '/query'],
    ['compare', <ComparePage key="compare" />, 'Compare', '/compare'],
    ['graph', <GraphPage key="graph" />, 'Knowledge Graph', '/graph'],
    ['synthesis', <SynthesisPage key="synthesis" />, 'Research synthesis', '/synthesis'],
    ['activity', <ActivityPage key="activity" />, 'Activity', '/activity'],
    ['settings', <SettingsPage key="settings" />, 'Settings', '/settings'],
  ])('%s mounts its heading', (_name, element, heading, path) => {
    renderPage(element, path)
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  })
})

const readyDoc = function readyDoc(id: string, filename: string): Record<string, unknown> {
  return {
    id,
    filename,
    content_type: 'application/pdf',
    size_bytes: 128,
    sha256: '0'.repeat(64),
    status: 'ready',
    created_at: '2026-01-01T00:00:00Z',
  }
}

const docList = function docList(ids: readonly string[]): Record<string, unknown> {
  const items = ids.map((id, i) => readyDoc(id, `paper${i}.pdf`))
  return { items, total: items.length, limit: 100, offset: 0 }
}

/** Core features render real payloads end to end without throwing. */
describe('workspace features render resolved data', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('graph: entity search, neighborhood viz, and node details render', async () => {
    vi.mocked(listDocuments).mockResolvedValueOnce(docList(['doc-1']) as never)
    vi.mocked(searchEntities).mockResolvedValueOnce([
      { id: 'e1', document_id: 'doc-1', name: 'Acme Corp', entity_type: 'organization', page_number: 1, mention_count: 3 },
      { id: 'e2', document_id: 'doc-1', name: 'Beta Labs', entity_type: 'organization', page_number: 1, mention_count: 2 },
    ] as never)
    // listRelations may now be called twice: once for the "all relations"
    // card on the right and once after an entity is selected.
    vi.mocked(listRelations).mockResolvedValue([
      { id: 'r1', document_id: 'doc-1', source_entity_id: 'e1', target_entity_id: 'e2', source_name: 'Acme Corp', target_name: 'Beta Labs', relation: 'acquired', evidence: 'Acme acquired Beta.', page_number: 1 },
    ] as never)
    vi.mocked(getNeighborhood).mockResolvedValueOnce({
      nodes: [
        { id: 'e1', name: 'Acme Corp', entity_type: 'organization' },
        { id: 'e2', name: 'Beta Labs', entity_type: 'organization' },
      ],
      edges: [{ source: 'e1', target: 'e2', relation: 'acquired' }],
    } as never)
    renderPage(<GraphPage key="graph" />, '/graph')
    // The entity list (left card) and the relation list (right card) both
    // surface entity names; scope the click to the entity button to avoid
    // ambiguity with relation rows.
    const entityButtons = await screen.findAllByRole('button', { name: /Acme Corp/ })
    const target = entityButtons[0]
    if (target) fireEvent.click(target)
    // SVG visualization renders the neighborhood nodes.
    expect(await screen.findByRole('img', { name: 'Entity neighborhood graph' })).toBeInTheDocument()
    expect(await screen.findByText('Open source document: paper0.pdf →')).toBeInTheDocument()
  })

  it('research: grounded answer with citations renders', async () => {
    vi.mocked(listDocuments).mockResolvedValueOnce(docList(['doc-1']) as never)
    vi.mocked(askQuestion).mockResolvedValueOnce({
      answer: 'Acme Corp acquired Beta Labs [1].',
      citations: [
        { chunk_id: 'c1', document_id: 'doc-1', page_number: 1, section: 'Intro', quote: 'Acme Corp acquired Beta Labs' },
      ],
      confidence: 0.92,
      model: 'test-model',
    } as never)
    renderPage(<QueryPage key="research" />, '/query')
    fireEvent.change(screen.getByLabelText('Research question'), { target: { value: 'What did Acme acquire?' } })
    // Retrieval options have no defaults — user must type them.
    fireEvent.change(screen.getByLabelText(/Top K/), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText(/Top N/), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    // Answer text plus the matching evidence quote both render the sentence.
    const matches = await screen.findAllByText(/Acme Corp acquired Beta Labs/)
    expect(matches.length).toBeGreaterThan(0)
  })

  it('compare: table and diff results render', async () => {
    vi.mocked(listDocuments).mockResolvedValue(docList(['doc-1', 'doc-2']) as never)
    vi.mocked(compareDocuments).mockResolvedValueOnce({
      documents: [
        { id: 'doc-1', filename: 'paper0.pdf' },
        { id: 'doc-2', filename: 'paper1.pdf' },
      ],
      rows: [
        {
          aspect: 'Methods',
          cells: [
            { document_id: 'doc-1', excerpt: 'Alpha method text.', chunk_id: 'c1', page_number: 1, section: 'Methods' },
            { document_id: 'doc-2', excerpt: 'Beta method text.', chunk_id: 'c2', page_number: 1, section: 'Methods' },
          ],
        },
      ],
      citations: [],
    } as never)
    renderPage(<ComparePage key="compare" />, '/compare')
    fireEvent.click(await screen.findByText('paper0.pdf'))
    fireEvent.click(await screen.findByText('paper1.pdf'))
    // Detail per cell has no default — user must type it.
    fireEvent.change(screen.getByLabelText(/Detail per cell/), { target: { value: '400' } })
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(await screen.findByText('Alpha method text.')).toBeInTheDocument()

    vi.mocked(diffDocuments).mockResolvedValueOnce({
      added: [{ text: 'Brand new clause here.', page_number: 1, section: null }],
      removed: [],
      modified: [{ old_text: 'Old wording.', new_text: 'New wording.', old_page: 1, new_page: 1 }],
      citations: [],
    } as never)
    fireEvent.click(screen.getByRole('tab', { name: 'Version diff' }))
    fireEvent.click(await screen.findByText('paper0.pdf'))
    fireEvent.click(await screen.findByText('paper1.pdf'))
    fireEvent.click(screen.getByRole('button', { name: 'Diff versions' }))
    expect(await screen.findByText('Brand new clause here.')).toBeInTheDocument()
    expect(await screen.findByText('Old wording.')).toBeInTheDocument()
  })

  it('synthesis: themes and gaps render cited', async () => {
    vi.mocked(listDocuments).mockResolvedValue(docList(['doc-1', 'doc-2']) as never)
    vi.mocked(synthesizeGaps).mockResolvedValueOnce({
      documents: ['doc-1', 'doc-2'],
      themes: [
        { label: 'Methods', summary: 'Covered by 2 of 2 documents.', document_count: 2, citations: [] },
      ],
      common_approaches: [],
      limitations: [],
      gaps: [
        { statement: 'Sparse variants remain unexplored.', kind: 'gap', citations: [] },
      ],
      citations: [],
    } as never)
    renderPage(<SynthesisPage key="synthesis" />, '/synthesis')
    fireEvent.click(await screen.findByText('paper0.pdf'))
    fireEvent.click(await screen.findByText('paper1.pdf'))
    // Items per section has no default — user must type it.
    fireEvent.change(screen.getByLabelText(/Items per section/), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate synthesis' }))
    expect(await screen.findByText('Sparse variants remain unexplored.')).toBeInTheDocument()
  })

  it('graph extraction kickoff does not crash the page', async () => {
    vi.mocked(listDocuments).mockResolvedValue(docList(['doc-1']) as never)
    vi.mocked(extractGraph).mockResolvedValueOnce('job-123' as never)
    renderPage(<GraphPage key="graph-extract" />, '/graph')
    // Listed in both the Step-1 source select and the Step-2 scope select.
    expect((await screen.findAllByText('paper0.pdf')).length).toBeGreaterThanOrEqual(2)
  })
})
