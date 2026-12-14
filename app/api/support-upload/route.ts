import { put } from '@vercel/blob'
import { NextResponse } from 'next/server'
import { detectImageType } from '@/lib/image-validation'

const MAX_BYTES = 5 * 1024 * 1024
const RATE_WINDOW_MS = 10 * 60 * 1000
const RATE_MAX_REQUESTS = 10

// Per-IP sliding window rate limiter to mitigate public upload abuse while
// keeping anonymous QR support submissions functional.
const uploadBuckets = new Map<string, number[]>()

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown'
}

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const cutoff = now - RATE_WINDOW_MS
  const timestamps = (uploadBuckets.get(ip) ?? []).filter((ts) => ts > cutoff)
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    uploadBuckets.set(ip, timestamps)
    return true
  }
  timestamps.push(now)
  uploadBuckets.set(ip, timestamps)
  if (uploadBuckets.size > 1000) {
    for (const [key, list] of uploadBuckets) {
      if (list.every((ts) => ts <= cutoff)) uploadBuckets.delete(key)
    }
  }
  return false
}

export async function POST(request: Request) {
  try {
    if (isRateLimited(getClientIp(request))) {
      return NextResponse.json({ error: 'uploadFailed' }, { status: 429 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null

    // `error` values are keys in the `errors` messages namespace — the client translates them.
    if (!file || !file.size) {
      return NextResponse.json({ error: 'noFile' }, { status: 400 })
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'fileTooLarge' }, { status: 400 })
    }

    const buffer = await file.arrayBuffer()
    const detected = detectImageType(new Uint8Array(buffer))
    if (!detected) {
      return NextResponse.json({ error: 'notImageFile' }, { status: 400 })
    }

    const blob = await put(`support/${Date.now()}-${crypto.randomUUID()}.${detected.ext}`, buffer, {
      access: 'private',
      contentType: detected.mime,
    })

    const proxyUrl = `/api/blob-image?url=${encodeURIComponent(blob.url)}`
    return NextResponse.json({ url: proxyUrl })
  } catch (error) {
    console.error('[support-upload] error:', error)
    return NextResponse.json({ error: 'uploadFailed' }, { status: 500 })
  }
}
