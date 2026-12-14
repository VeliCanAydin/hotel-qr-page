import { del, put } from '@vercel/blob'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { menuItemImages } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import { detectImageType } from '@/lib/image-validation'

export async function POST(request: Request) {
  try {
    await requireAdmin('/dashboard/services/restaurant')
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const itemId = formData.get('itemId') as string | null

    if (!file || !file.size) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }
    if (!itemId) {
      return NextResponse.json({ error: 'No itemId provided' }, { status: 400 })
    }
    if (file.size > 4 * 1024 * 1024) {
      return NextResponse.json({ error: 'File too large (max 4 MB)' }, { status: 400 })
    }

    const buffer = await file.arrayBuffer()
    const detected = detectImageType(new Uint8Array(buffer))
    if (!detected) {
      return NextResponse.json({ error: 'Only valid image files are allowed' }, { status: 400 })
    }

    const existingRows = await db
      .select({ proxyUrl: menuItemImages.proxyUrl })
      .from(menuItemImages)
      .where(eq(menuItemImages.itemId, itemId))
      .limit(1)
    const oldProxyUrl = existingRows[0]?.proxyUrl

    const baseName =
      file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 60) || 'image'
    const blob = await put(`menu/${itemId}-${baseName}.${detected.ext}`, buffer, {
      access: 'private',
      contentType: detected.mime,
    })

    const proxyUrl = `/api/blob-image?url=${encodeURIComponent(blob.url)}`

    await db
      .insert(menuItemImages)
      .values({ itemId, proxyUrl })
      .onConflictDoUpdate({ target: menuItemImages.itemId, set: { proxyUrl } })

    if (oldProxyUrl && oldProxyUrl !== proxyUrl) {
      try {
        const oldBlobUrl = new URL(oldProxyUrl, 'http://localhost').searchParams.get('url')
        if (oldBlobUrl) {
          await del(oldBlobUrl)
        }
      } catch (cleanupErr) {
        console.error('[upload] old blob cleanup failed:', cleanupErr)
      }
    }

    return NextResponse.json({ url: proxyUrl })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[upload] error:', message, err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
