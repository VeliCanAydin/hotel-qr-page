'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import QRCode from 'qrcode'
import { toast } from 'sonner'
import { Copy, Download, QrCode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { sanitizeQrSource } from '@/lib/analytics'

const TARGET_PAGES = [
  { value: '/', label: 'Ana Sayfa (Otomatik Dil)' },
  { value: '/restaurants', label: 'Restoranlar' },
  { value: '/bars', label: 'Barlar' },
  { value: '/room-service', label: 'Oda Servisi' },
  { value: '/spa', label: 'Spa' },
  { value: '/wellness', label: 'Wellness' },
  { value: '/events', label: 'Etkinlikler' },
  { value: '/beach-pools', label: 'Plaj ve Havuzlar' },
  { value: '/feedback', label: 'Geri Bildirim ve Destek' },
  { value: '/hotel-info', label: 'Otel Bilgileri' },
] as const

const subscribeNoop = () => () => {}

export function QrGeneratorCard() {
  const defaultOrigin = useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => 'https://dosinia.hotel'
  )
  const [locationName, setLocationName] = useState('Havuz Bar')
  const [targetPath, setTargetPath] = useState<string>('/')
  const [customOrigin, setCustomOrigin] = useState<string | null>(null)
  const [rendered, setRendered] = useState<{ url: string; svg: string }>({ url: '', svg: '' })

  const origin = customOrigin ?? defaultOrigin
  const slug = useMemo(() => sanitizeQrSource(locationName) ?? 'lobby', [locationName])

  const targetUrl = useMemo(() => {
    const cleanOrigin = origin.trim().replace(/\/+$/, '') || 'https://dosinia.hotel'
    const normalizedPath = targetPath === '/' ? '' : targetPath
    return `${cleanOrigin}${normalizedPath}?src=${encodeURIComponent(slug)}`
  }, [origin, targetPath, slug])

  useEffect(() => {
    let cancelled = false
    QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 2,
      width: 240,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((svg) => {
        if (!cancelled) setRendered({ url: targetUrl, svg })
      })
      .catch(() => {
        if (!cancelled) setRendered({ url: targetUrl, svg: '' })
      })
    return () => {
      cancelled = true
    }
  }, [targetUrl])

  const svgMarkup = rendered.url === targetUrl ? rendered.svg : ''
  const isGenerating = rendered.url !== targetUrl

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(targetUrl)
      toast.success('QR bağlantısı kopyalandı')
    } catch {
      toast.error('Bağlantı kopyalanamadı')
    }
  }

  function handleDownloadSvg() {
    if (!svgMarkup) return
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `qr-${slug}.svg`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success(`qr-${slug}.svg indirildi`)
  }

  async function handleDownloadPng() {
    try {
      const dataUrl = await QRCode.toDataURL(targetUrl, {
        margin: 2,
        width: 1024,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `qr-${slug}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      toast.success(`qr-${slug}.png (1024px) indirildi`)
    } catch {
      toast.error('PNG oluşturulamadı')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <QrCode className="h-4 w-4" />
          Baskıya Hazır QR Kod Üretici
        </CardTitle>
        <CardDescription>
          Odalar, barlar, lobi veya masalar için etiketli QR kodları oluşturun; taramalar yukarıdaki QR Analitiği bölümünde otomatik olarak görünür.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[1fr_240px]">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qr-location">Konum / Yerleşim Adı</Label>
              <Input
                id="qr-location"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="örn. Havuz Bar, Lobi, Oda 304"
                maxLength={50}
              />
              <p className="text-xs text-muted-foreground">
                İzleme etiketi: <span className="font-mono">src:{slug}</span>
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qr-target">Hedef Misafir Sayfası</Label>
              <Select value={targetPath} onValueChange={setTargetPath}>
                <SelectTrigger id="qr-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_PAGES.map((page) => (
                    <SelectItem key={page.value} value={page.value}>
                      {page.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qr-origin">Otel Alan Adı (URL)</Label>
            <Input
              id="qr-origin"
              value={origin}
              onChange={(e) => setCustomOrigin(e.target.value)}
              placeholder="https://otel-alan-adiniz.com"
            />
          </div>

          <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Oluşturulan Bağlantı
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate text-xs font-mono">{targetUrl}</code>
              <Button type="button" variant="outline" size="sm" onClick={handleCopyUrl}>
                <Copy className="h-3.5 w-3.5 mr-1.5" />
                Kopyala
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={handleDownloadSvg} disabled={!svgMarkup}>
              <Download className="h-3.5 w-3.5 mr-1.5" />
              SVG İndir (Baskı)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleDownloadPng} disabled={!svgMarkup}>
              <Download className="h-3.5 w-3.5 mr-1.5" />
              PNG İndir (1024px)
            </Button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border bg-white p-4 text-slate-900">
          {svgMarkup && !isGenerating ? (
            <div
              className="w-48 h-48 [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <div className="flex h-48 w-48 items-center justify-center text-xs text-muted-foreground">
              Oluşturuluyor…
            </div>
          )}
          <span className="mt-2 text-xs font-semibold tracking-tight text-slate-700">
            {locationName.trim() || slug}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
