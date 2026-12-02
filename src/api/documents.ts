import axios from 'axios'
import apiClient, { putToPresignedUrl } from '@/api/client'
import type {
  ApiChunkList,
  ApiDocument,
  ApiDocumentList,
  ApiDocumentStatus,
  ApiPresign,
} from '@/api/types'

export interface UploadProgress {
  readonly loaded: number
  readonly total?: number | undefined
}

export interface DirectUploadOptions {
  readonly signal?: AbortSignal | undefined
}

/** Upload a file; returns the created document record (201). */
export const uploadDocument = async function uploadDocument(
  file: File,
  onProgress?: (progress: UploadProgress) => void,
  options: DirectUploadOptions = {},
): Promise<ApiDocument> {
  const form = new FormData()
  form.append('file', file, file.name)
  return (
    await apiClient.instance.post<ApiDocument>('/documents', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Large uploads need a generous timeout; 30 minutes covers multi-GB
      // bodies on slow links. The server-side cap (FILE_UPLOAD__MAX_UPLOAD_SIZE_MB)
      // is the authoritative size limit and will reject oversize bodies with 413.
      timeout: 1_800_000,
      ...(options.signal != null ? { signal: options.signal } : {}),
      onUploadProgress: (event) => {
        onProgress?.({ loaded: event.loaded, total: event.total })
      },
    })
  ).data
}

export const SUPPORTED_EXTENSIONS: readonly string[] = ['pdf', 'docx', 'png', 'jpg', 'jpeg', 'tiff', 'tif']

/**
 * Soft client-side hint shown in the UI as the documented default. The
 * authoritative size limit lives on the server (FILE_UPLOAD__MAX_UPLOAD_SIZE_MB
 * — 2 GB by default, 20 GB cap). Oversize files are still allowed through the
 * picker; the backend returns 413 with a clear message when the real cap is
 * exceeded, so users get a single source of truth instead of two.
 */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024

/**
 * Client-side validation: extension allow-list and non-empty payload. The
 * server is the final authority on size and content, so we deliberately do
 * not block the user here for any file the backend will accept.
 */
export const validateFile = function validateFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : ''
  if (ext.length === 0 || !SUPPORTED_EXTENSIONS.includes(ext)) {
    return 'Unsupported file type. Please upload PDF, DOCX, PNG, JPG or TIFF.'
  }
  if (file.size === 0) {
    return 'This file is empty. Please choose a file with content.'
  }
  return null
}

export type DocumentSort = 'newest' | 'oldest' | 'name' | 'size'
export type DocumentFileType = 'pdf' | 'docx' | 'image' | 'other'

export interface ListDocumentsOptions {
  readonly search?: string | undefined
  readonly status?: string | undefined
  readonly fileType?: DocumentFileType | undefined
  readonly sort?: DocumentSort | undefined
  readonly signal?: AbortSignal | undefined
}

/** List owned documents with server-side search/filter/sort/pagination. */
export const listDocuments = async function listDocuments(
  limit = 20,
  offset = 0,
  options: ListDocumentsOptions = {},
): Promise<ApiDocumentList> {
  return (
    await apiClient.get<ApiDocumentList>('/documents', {
      params: {
        limit,
        offset,
        ...(options.search != null && options.search.trim().length > 0
          ? { search: options.search.trim().slice(0, 200) }
          : {}),
        ...(options.status != null && options.status !== 'all' ? { status: options.status } : {}),
        ...(options.fileType != null ? { file_type: options.fileType } : {}),
        ...(options.sort != null ? { sort: options.sort } : {}),
      },
      ...(options.signal != null ? { signal: options.signal } : {}),
    })
  ).data
}

/** Fetch one owned document. */
export const getDocument = async function getDocument(id: string): Promise<ApiDocument> {
  return (await apiClient.get<ApiDocument>(`/documents/${id}`)).data
}

/** Processing status plus stored chunk count. */
export const getDocumentStatus = async function getDocumentStatus(
  id: string,
): Promise<ApiDocumentStatus> {
  return (await apiClient.get<ApiDocumentStatus>(`/documents/${id}/status`)).data
}

/** Paginated chunks in chunk_index order. */
export const listChunks = async function listChunks(
  id: string,
  limit = 20,
  offset = 0,
): Promise<ApiChunkList> {
  return (
    await apiClient.get<ApiChunkList>(`/documents/${id}/chunks`, {
      params: { limit, offset },
    })
  ).data
}

/** Enqueue idempotent processing; resolves to the job id. */
export const processDocument = async function processDocument(id: string): Promise<string> {
  const body = (await apiClient.post<{ job_id: string }>(`/documents/${id}/process`)).data
  return body.job_id
}

/** Reserve a presigned S3 PUT for a huge file (browser uploads direct). */
export const presignUpload = async function presignUpload(
  filename: string,
  sizeBytes: number,
  contentType?: string,
): Promise<ApiPresign> {
  return (
    await apiClient.post<ApiPresign>('/documents/presign', {
      filename,
      size_bytes: sizeBytes,
      ...(contentType != null && contentType.length > 0 ? { content_type: contentType } : {}),
    })
  ).data
}

/** Confirm a presigned upload finished; server verifies and creates the row. */
export const completeUpload = async function completeUpload(
  key: string,
  filename: string,
): Promise<ApiDocument> {
  return (await apiClient.post<ApiDocument>('/documents/complete', { key, filename })).data
}

export interface SmartUploadOptions {
  readonly signal?: AbortSignal | undefined
}

/**
 * Smart upload: tries presigned S3 PUT for files >32MB (scalable, API never
 * proxies bytes), falls back to direct multipart on 404/409/501/503
 * (standalone has no S3). The S3 PUT uses a raw credential-free request —
 * never the authenticated API instance — so no bearer token or cookies
 * leak to object storage. Progress covers both PUT and multipart phases.
 * A cancelled upload (AbortSignal) never falls back; it rejects immediately.
 */
export const uploadDocumentSmart = async function uploadDocumentSmart(
  file: File,
  onProgress?: (progress: UploadProgress) => void,
  options: SmartUploadOptions = {},
): Promise<ApiDocument> {
  const HUGE = 32 * 1024 * 1024
  if (file.size > HUGE) {
    try {
      const ticket = await presignUpload(file.name, file.size, file.type)
      if (options.signal?.aborted === true) {
        throw new axios.CanceledError('Upload cancelled')
      }
      // One retry for transient network failures (no response received);
      // HTTP error statuses fall through to the fallback logic below.
      let putAttempt = 0
      for (;;) {
        try {
          await putToPresignedUrl(ticket.upload_url, file, {
            contentType: file.type || undefined,
            signal: options.signal,
            onProgress: (loaded, total) => {
              onProgress?.({ loaded, total })
            },
          })
          break
        } catch (putErr: unknown) {
          putAttempt += 1
          const noResponse = axios.isAxiosError(putErr) && putErr.response == null
          const aborted = axios.isAxiosError(putErr) && putErr.code === 'ERR_CANCELED'
          if (aborted) throw putErr
          const signalled = options.signal?.aborted ?? false
          if (noResponse && putAttempt < 2 && !signalled) continue
          throw putErr
        }
      }
      onProgress?.({ loaded: file.size, total: file.size })
      return await completeUpload(ticket.key, file.name)
    } catch (err: unknown) {
      const aborted = axios.isAxiosError(err) && err.code === 'ERR_CANCELED'
      // Cancellation is final: never mask it with a fallback upload.
      if (aborted || options.signal?.aborted === true) throw err
      // Standalone/no-S3: fall through to direct upload below.
      const status =
        typeof err === 'object' && err != null && 'response' in err
          ? (err as { response?: { status?: number } }).response?.status
          : undefined
      if (status != null && ![404, 409, 501, 503].includes(status)) throw err
    }
  }
  return uploadDocument(file, onProgress, options)
}

/**
 * Permanently delete a document and its derived artifacts. The server
 * cascades chunks, graph rows, Qdrant points, and the stored bytes; the
 * frontend invalidates the documents list once the 204 returns.
 */
export const deleteDocument = async function deleteDocument(id: string): Promise<void> {
  await apiClient.delete<void>(`/documents/${id}`)
}
