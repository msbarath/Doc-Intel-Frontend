import { afterEach, describe, expect, it, vi } from 'vitest'
import axios from 'axios'

import apiClient from './client'
import {
  completeUpload,
  listDocuments,
  presignUpload,
  uploadDocument,
  uploadDocumentSmart,
  validateFile,
} from './documents'

const docFixture = {
  id: 'doc-1',
  filename: 'big.pdf',
  content_type: 'application/pdf',
  size_bytes: 40 * 1024 * 1024,
  status: 'uploaded',
  created_at: new Date().toISOString(),
} as never

const bigFile = (): File => {
  const file = new File(['%PDF-1.4 body'], 'big.pdf', { type: 'application/pdf' })
  Object.defineProperty(file, 'size', { value: 40 * 1024 * 1024 })
  return file
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('validateFile', () => {
  it('rejects disallowed extensions and empty files', () => {
    const exe = new File(['x'], 'evil.exe', { type: 'application/octet-stream' })
    expect(validateFile(exe)).toMatch(/unsupported file type/i)
    const empty = new File([], 'empty.pdf', { type: 'application/pdf' })
    expect(validateFile(empty)).toMatch(/empty/i)
  })

  it('accepts supported types', () => {
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })
    expect(validateFile(pdf)).toBeNull()
  })
})

describe('listDocuments', () => {
  it('sends server-side search/filter/sort/pagination params', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [], total: 0 } } as never)
    await listDocuments(20, 40, { search: 'report', status: 'ready', fileType: 'pdf', sort: 'name' })
    expect(getSpy).toHaveBeenCalledTimes(1)
    const [url, config] = getSpy.mock.calls[0] as [string, { params: Record<string, unknown> }]
    expect(url).toBe('/documents')
    expect(config.params).toMatchObject({
      limit: 20,
      offset: 40,
      search: 'report',
      status: 'ready',
      file_type: 'pdf',
      sort: 'name',
    })
  })

  it('omits empty filters so the full library stays reachable', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [], total: 0 } } as never)
    await listDocuments(20, 0, {})
    const [, config] = getSpy.mock.calls[0] as [string, { params: Record<string, unknown> }]
    expect(config.params).not.toHaveProperty('search')
    expect(config.params).not.toHaveProperty('status')
    expect(config.params).not.toHaveProperty('file_type')
  })
})

describe('presigned upload path', () => {
  it('PUTs bytes with the raw client — no Authorization header, no cookies', async () => {
    const ticket = {
      data: {
        key: 'documents/abc.pdf',
        upload_url: 'https://s3.example/put',
        method: 'PUT',
        expires_in: 3600,
        max_size_mb: 2048,
      },
    }
    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(((url: string) => {
      if (url === '/documents/presign') {
        return Promise.resolve(ticket as never)
      }
      return Promise.resolve({ data: docFixture } as never)
    }) as never)
    const rawPut = vi.spyOn(axios, 'put').mockResolvedValue({} as never)
    const instancePut = vi.spyOn(apiClient.instance, 'put').mockResolvedValue({} as never)

    const doc = await uploadDocumentSmart(bigFile())

    expect(doc).toEqual(docFixture)
    // The S3 hop bypasses the authenticated instance entirely.
    expect(instancePut).not.toHaveBeenCalled()
    expect(rawPut).toHaveBeenCalledTimes(1)
    const [url, body, config] = rawPut.mock.calls[0] as [string, unknown, Record<string, unknown>]
    expect(url).toBe('https://s3.example/put')
    expect(body).toBeInstanceOf(File)
    expect(config['withCredentials']).toBe(false)
    const headers = config['headers'] as Record<string, string>
    expect(headers['Authorization'] ?? null).toBeNull()
    // presign + complete still use the authenticated API client.
    expect(postSpy).toHaveBeenCalledWith('/documents/presign', expect.anything())
    expect(postSpy).toHaveBeenCalledWith('/documents/complete', expect.anything())
  })

  it('falls back to direct upload when presign is unavailable (standalone)', async () => {
    const err503 = new axios.AxiosError('unavailable')
    err503.response = { status: 503 } as never
    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(((url: string) => {
      if (url === '/documents/presign') return Promise.reject(err503)
      return Promise.resolve({ data: docFixture } as never)
    }) as never)
    const rawPut = vi.spyOn(axios, 'put').mockResolvedValue({} as never)
    // Direct upload goes through the instance (multipart), not apiClient.post.
    const directPost = vi
      .spyOn(apiClient.instance, 'post')
      .mockResolvedValue({ data: docFixture } as never)

    const doc = await uploadDocumentSmart(bigFile())

    expect(doc).toEqual(docFixture)
    expect(rawPut).not.toHaveBeenCalled()
    expect(postSpy).toHaveBeenCalledWith('/documents/presign', expect.anything())
    expect(directPost).toHaveBeenCalledWith('/documents', expect.any(FormData), expect.anything())
  })

  it('rethrows non-fallback failures without direct upload', async () => {
    const err422 = new axios.AxiosError('invalid')
    err422.response = { status: 422 } as never
    vi.spyOn(apiClient, 'post').mockImplementation(((url: string) => {
      if (url === '/documents/presign') {
        return Promise.resolve({
          data: {
            key: 'documents/abc.pdf',
            upload_url: 'https://s3.example/put',
            method: 'PUT',
            expires_in: 3600,
            max_size_mb: 2048,
          },
        } as never)
      }
      return Promise.reject(err422)
    }) as never)
    vi.spyOn(axios, 'put').mockResolvedValue({} as never)
    const directPost = vi.spyOn(apiClient.instance, 'post')

    await expect(uploadDocumentSmart(bigFile())).rejects.toBe(err422)
    expect(directPost).not.toHaveBeenCalled()
  })

  it('cancellation rejects without falling back to direct upload', async () => {
    vi.spyOn(apiClient, 'post').mockImplementation(((url: string) => {
      if (url === '/documents/presign') {
        return Promise.resolve({
          data: {
            key: 'documents/abc.pdf',
            upload_url: 'https://s3.example/put',
            method: 'PUT',
            expires_in: 3600,
            max_size_mb: 2048,
          },
        } as never)
      }
      return Promise.resolve({ data: docFixture } as never)
    }) as never)
    const cancelErr = new axios.CanceledError('canceled')
    vi.spyOn(axios, 'put').mockRejectedValue(cancelErr)
    const directPost = vi.spyOn(apiClient.instance, 'post')
    const controller = new AbortController()
    controller.abort()

    await expect(
      uploadDocumentSmart(bigFile(), undefined, { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'ERR_CANCELED' })
    expect(directPost).not.toHaveBeenCalled()
  })
})

describe('direct upload + presign/complete wrappers', () => {
  it('uploads multipart form data', async () => {
    const postSpy = vi.spyOn(apiClient.instance, 'post').mockResolvedValue({ data: docFixture } as never)
    const file = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })
    await expect(uploadDocument(file)).resolves.toEqual(docFixture)
    expect(postSpy).toHaveBeenCalledWith('/documents', expect.any(FormData), expect.anything())
  })

  it('presign/complete hit the authenticated API', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {} } as never)
    await presignUpload('a.pdf', 10)
    expect(postSpy).toHaveBeenCalledWith('/documents/presign', expect.objectContaining({ filename: 'a.pdf' }))
    await completeUpload('documents/abc.pdf', 'a.pdf')
    expect(postSpy).toHaveBeenCalledWith('/documents/complete', expect.anything())
  })
})
