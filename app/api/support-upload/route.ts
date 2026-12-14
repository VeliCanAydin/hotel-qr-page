import { put } from '@vercel/blob'
import { NextResponse } from 'next/server'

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

type DetectedImage = { ext: string; mime: string }

function detectImageType(bytes: Uint8Array): DetectedImage | null {
  if (bytes.length < 12) return null

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' }
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' }
  }
  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { ext: 'gif', mime: 'image/gif' }
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' }
  }
  // ISO BMFF (HEIC/HEIF/AVIF): "ftyp" at offset 4
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11])
    if (brand === 'avif' || brand === 'avis') {
      return { ext: 'avif', mime: 'image/avif' }
    }
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return { ext: 'heic', mime: 'image/heic' }
    }
  }
  return null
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
