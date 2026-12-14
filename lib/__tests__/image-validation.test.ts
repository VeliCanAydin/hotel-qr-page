import { describe, expect, it } from 'bun:test'
import { detectImageType } from '@/lib/image-validation'

function padToLength(prefix: number[], totalLength = 16): Uint8Array {
  const bytes = new Uint8Array(totalLength)
  bytes.set(prefix)
  return bytes
}

function makeIsoBmffHeader(brand: string): Uint8Array {
  const bytes = new Uint8Array(16)
  // Box size (16 bytes) + "ftyp" + 4-byte major brand
  bytes[3] = 0x10
  bytes.set([0x66, 0x74, 0x79, 0x70], 4)
  for (let i = 0; i < 4; i += 1) {
    bytes[8 + i] = brand.charCodeAt(i)
  }
  return bytes
}

describe('detectImageType', () => {
  it('detects JPEG magic bytes', () => {
    const jpeg = padToLength([0xff, 0xd8, 0xff, 0xe0])
    expect(detectImageType(jpeg)).toEqual({ ext: 'jpg', mime: 'image/jpeg' })
  })

  it('detects PNG magic bytes', () => {
    const png = padToLength([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(detectImageType(png)).toEqual({ ext: 'png', mime: 'image/png' })
  })

  it('detects GIF87a and GIF89a magic bytes', () => {
    const gif87a = padToLength([0x47, 0x49, 0x46, 0x38, 0x37, 0x61])
    const gif89a = padToLength([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
    expect(detectImageType(gif87a)).toEqual({ ext: 'gif', mime: 'image/gif' })
    expect(detectImageType(gif89a)).toEqual({ ext: 'gif', mime: 'image/gif' })
  })

  it('detects WebP RIFF....WEBP magic bytes', () => {
    const webp = padToLength([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00, // size
      0x57, 0x45, 0x42, 0x50, // WEBP
    ])
    expect(detectImageType(webp)).toEqual({ ext: 'webp', mime: 'image/webp' })
  })

  it('detects AVIF ISO BMFF headers', () => {
    expect(detectImageType(makeIsoBmffHeader('avif'))).toEqual({
      ext: 'avif',
      mime: 'image/avif',
    })
    expect(detectImageType(makeIsoBmffHeader('avis'))).toEqual({
      ext: 'avif',
      mime: 'image/avif',
    })
  })

  it('detects HEIC (heic and mif1) ISO BMFF headers', () => {
    expect(detectImageType(makeIsoBmffHeader('heic'))).toEqual({
      ext: 'heic',
      mime: 'image/heic',
    })
    expect(detectImageType(makeIsoBmffHeader('mif1'))).toEqual({
      ext: 'heic',
      mime: 'image/heic',
    })
  })

  it('rejects empty, short (< 12 bytes), text, HTML, and SVG payloads', () => {
    const encoder = new TextEncoder()

    expect(detectImageType(new Uint8Array())).toBeNull()
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBeNull()
    expect(detectImageType(new Uint8Array(11))).toBeNull()
    expect(detectImageType(encoder.encode('hello world plain text payload'))).toBeNull()
    expect(detectImageType(encoder.encode('<!DOCTYPE html><html><body>hi</body></html>'))).toBeNull()
    expect(
      detectImageType(encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))
    ).toBeNull()
  })
})
