/** Shared API shapes mirroring backend Pydantic contracts. */

/**
 * Browser-facing auth response: access token only.
 * The refresh JWT is delivered exclusively as an httpOnly cookie
 * (`Set-Cookie`) so page JavaScript can never read or persist it.
 * Mirrors backend `TokenResponse`.
 */
export interface TokenResponse {
  readonly access_token: string
  readonly token_type: string
}

/**
 * @deprecated Browser code must use {@link TokenResponse}. The refresh JWT
 * never touches page JS — it lives in the httpOnly cookie. Kept only for
 * non-browser API clients that rotate via the JSON body fallback.
 */
export interface TokenPair {
  readonly access_token: string
  readonly refresh_token: string
  readonly token_type: string
}

export interface ApiUser {
  readonly id: string
  readonly email: string
  readonly name: string
  readonly is_active: boolean
  readonly is_admin: boolean
  readonly created_at: string
}

/** Enumeration-safe forgot-password response. Mirrors backend `ForgotPasswordResponse`. */
export interface ForgotPasswordResponse {
  readonly status: string
  readonly delivery: 'email' | 'dev-inbox'
  readonly detail: string
}

/** One refresh-token session (no token material). Mirrors backend `SessionRead`. */
export interface ApiSession {
  readonly id: string
  readonly created_at: string
  readonly expires_at: string
  readonly revoked_at: string | null
  readonly is_current: boolean
  readonly ip_address: string | null
  readonly user_agent: string | null
}

export interface ApiSessionList {
  readonly items: readonly ApiSession[]
}

/** Public OAuth availability. Mirrors backend `OAuthStatusResponse`. */
export interface OAuthStatus {
  readonly google_enabled: boolean
}

export interface ApiDocument {
  readonly id: string
  readonly filename: string
  readonly content_type: string
  readonly size_bytes: number
  readonly sha256: string
  readonly status: string
  readonly created_at: string
}

export interface ApiDocumentList {
  readonly items: readonly ApiDocument[]
  readonly total: number
  readonly limit: number
  readonly offset: number
}

export interface ApiChunk {
  readonly id: string
  readonly chunk_index: number
  readonly page_number: number | null
  readonly section: string | null
  readonly text: string
  readonly token_count: number
  readonly created_at: string
}

export interface ApiChunkList {
  readonly items: readonly ApiChunk[]
  readonly total: number
  readonly limit: number
  readonly offset: number
}

export interface ApiDocumentStatus {
  readonly document_id: string
  readonly status: string
  readonly chunk_count: number
}

export interface ApiCitation {
  readonly chunk_id: string
  readonly document_id: string
  readonly page_number: number | null
  readonly section: string | null
  readonly quote: string
}

export interface ApiQueryResponse {
  readonly answer: string
  readonly citations: readonly ApiCitation[]
  readonly confidence: number
  readonly model: string
}

export interface ApiAIStatus {
  readonly llm_configured: boolean
  readonly llm_provider: string
  readonly llm_model: string
  readonly embeddings_backend: string
  readonly embeddings_dimension: number
}

export interface ApiPresign {
  readonly key: string
  readonly upload_url: string
  readonly method: string
  readonly expires_in: number
  readonly max_size_mb: number
}

export interface ApiCompareCell {
  readonly document_id: string
  readonly excerpt: string
  readonly chunk_id: string | null
  readonly page_number: number | null
  readonly section: string | null
}

export interface ApiCompareRow {
  readonly aspect: string
  readonly cells: readonly ApiCompareCell[]
}

export interface ApiCompareResponse {
  readonly documents: readonly { readonly id: string; readonly filename: string }[]
  readonly rows: readonly ApiCompareRow[]
  readonly citations: readonly ApiCitation[]
}

export interface ApiDiffClause {
  readonly text: string
  readonly page_number: number | null
  readonly section: string | null
}

export interface ApiDiffModified {
  readonly old_text: string
  readonly new_text: string
  readonly old_page: number | null
  readonly new_page: number | null
}

export interface ApiDiffResponse {
  readonly added: readonly ApiDiffClause[]
  readonly removed: readonly ApiDiffClause[]
  readonly modified: readonly ApiDiffModified[]
  readonly citations: readonly ApiCitation[]
}

export interface ApiEntity {
  readonly id: string
  readonly document_id: string
  readonly name: string
  readonly entity_type: string
  readonly page_number: number | null
  readonly mention_count: number
}

export interface ApiRelation {
  readonly id: string
  readonly document_id: string
  readonly source_entity_id: string
  readonly target_entity_id: string
  readonly source_name: string
  readonly target_name: string
  readonly relation: string
  readonly evidence: string
  readonly page_number: number | null
}

export interface ApiNeighborhood {
  readonly nodes: readonly {
    readonly id: string
    readonly name: string
    readonly entity_type: string
  }[]
  readonly edges: readonly {
    readonly source: string
    readonly target: string
    readonly relation: string
  }[]
}

export interface ApiTheme {
  readonly label: string
  readonly summary: string
  readonly document_count: number
  readonly citations: readonly ApiCitation[]
}

export interface ApiFinding {
  readonly statement: string
  readonly kind: string
  readonly citations: readonly ApiCitation[]
}

export interface ApiSynthesis {
  readonly documents: readonly string[]
  readonly themes: readonly ApiTheme[]
  readonly common_approaches: readonly ApiFinding[]
  readonly limitations: readonly ApiFinding[]
  readonly gaps: readonly ApiFinding[]
  readonly citations: readonly ApiCitation[]
}

export type ApiActivityKind = 'question' | 'upload' | 'comparison' | 'synthesis' | 'graph'

export interface ApiActivity {
  readonly id: string
  readonly kind: string
  readonly title: string
  readonly detail: string
  readonly created_at: string
}

export interface ApiActivityList {
  readonly items: readonly ApiActivity[]
  readonly total: number
}

export interface ApiPreferences {
  readonly theme: 'light' | 'dark'
  readonly sidebar_collapsed: boolean
}
