"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useAutoRefresh } from "@/hooks/use-auto-refresh"
import { format, isToday, parseISO, isValid } from "date-fns"
import { tr } from "date-fns/locale"
import { CalendarDays, ChevronDown, Clock3, MessageSquareText, Search, UsersRound } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { updateGuestSupportRequest, type GuestSupportRequest } from "@/lib/actions/support-requests"

type ServerRequest = GuestSupportRequest & { createdAtFormatted?: string }
type Props = { initialRequests: ServerRequest[]; totalCount: number; limit: number }

const TYPE_LABELS: Record<string, string> = {
  support: 'Destek',
  complaint: 'Şikayet',
}

const STATUS_LABELS: Record<string, string> = {
  open: 'Açık',
  'in-progress': 'İşlemde',
  resolved: 'Çözüldü',
}

function formatDateLabel(date: Date) {
  return isToday(date) ? 'Bugün' : format(date, 'd MMMM yyyy, EEEE', { locale: tr })
}

function formatDateTime(date: Date) {
  return `${format(date, 'dd.MM.yyyy', { locale: tr })} · ${format(date, 'HH:mm', { locale: tr })}`
}

function formatCreatedAt(value: string) {
  const parsed = parseISO(value)
  if (isValid(parsed)) return formatDateTime(parsed)
  const fallback = new Date(value)
  if (isValid(fallback)) return formatDateTime(fallback)
  return value
}

function formatGroupDate(value: string) {
  const parsed = parseISO(value)
  if (isValid(parsed)) return formatDateLabel(parsed)
  const fallback = new Date(value)
  if (isValid(fallback)) return formatDateLabel(fallback)
  return value
}

function truncateText(value: string, maxLength: number) {
  const text = value.trim()
  if (!text) return ''
  if (text.length <= maxLength) return text
  return `${text.slice(0, maxLength - 1).trimEnd()}…`
}

function SupportRequestCard({
  request,
  onOpen,
  onPreviewAttachment,
}: {
  request: ServerRequest
  onOpen: (request: ServerRequest) => void
  onPreviewAttachment: (imageUrl: string) => void
}) {
  const guestLabel = request.guestName || 'İsimsiz misafir'
  const createdLabel = request.createdAtFormatted ?? formatCreatedAt(String(request.createdAt))
  const subjectPreview = truncateText(request.subject, 90) || 'Konu belirtilmedi.'
  const messagePreview = truncateText(request.message, 120) || 'Mesaj belirtilmedi.'
  const hasAttachment = Boolean(request.imageUrl)

  return (
    <details className="group rounded-xl border border-border/70 bg-card/80 shadow-sm transition-shadow open:shadow-md">
      <summary className="cursor-pointer list-none p-4 outline-none">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {guestLabel.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'M'}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-base font-semibold leading-none">{guestLabel}</div>
                  {request.roomNumber ? <Badge variant="outline">Oda {request.roomNumber}</Badge> : null}
                  <Badge variant="secondary" className="gap-1.5">
                    <CalendarDays className="size-3.5" />
                    {TYPE_LABELS[request.requestType] ?? request.requestType}
                  </Badge>
                  <Badge variant="outline" className="gap-1.5">
                    <UsersRound className="size-3.5" />
                    {STATUS_LABELS[request.status] ?? request.status}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
                  <span>{createdLabel}</span>
                  <span>·</span>
                  <span>#{request.id}</span>
                </div>

                <div className="grid gap-2 md:grid-cols-2">
                  <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/5 px-3 py-2">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Konu</div>
                    <p className="mt-1 truncate text-sm text-foreground/90" title={request.subject}>{subjectPreview}</p>
                  </div>
                  <div className="rounded-lg border border-destructive/15 bg-destructive/5 px-3 py-2">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-destructive">Mesaj</div>
                    <p className="mt-1 truncate text-sm text-foreground/90" title={request.message}>{messagePreview}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 lg:flex-col lg:items-end lg:gap-2">
            <Badge variant="outline" className={cn('gap-1.5 font-semibold', request.status === 'resolved' ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' : request.status === 'in-progress' ? 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300' : 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-300')}>
              <Clock3 className="size-3.5" />
              {STATUS_LABELS[request.status] ?? request.status}
            </Badge>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock3 className="size-3.5" />
              <span>{createdLabel}</span>
            </div>
            <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
          </div>
        </div>
      </summary>

      <div className="border-t px-4 pb-4 pt-0 sm:px-5">
        <div className="space-y-4 pt-4">
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Talep Detayları</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Tür</dt>
              <dd>{TYPE_LABELS[request.requestType] ?? request.requestType}</dd>
              <dt className="text-muted-foreground">Durum</dt>
              <dd>{STATUS_LABELS[request.status] ?? request.status}</dd>
              <dt className="text-muted-foreground">Kategori</dt>
              <dd className="capitalize">{request.issueCategory.replace(/-/g, ' ')}</dd>
              <dt className="text-muted-foreground">Oda</dt>
              <dd>{request.roomNumber || '—'}</dd>
            </dl>
          </div>

          <Separator />

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Konunun Tamamı</div>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground/90">{request.subject || 'Konu belirtilmedi.'}</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Mesajın Tamamı</div>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground/90">{request.message || 'Mesaj belirtilmedi.'}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpen(request)}>Talebi Aç</Button>
            {hasAttachment ? (
              <Button variant="outline" size="sm" onClick={() => onPreviewAttachment(request.imageUrl)}>
                Eki Görüntüle
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </details>
  )
}

export default function SupportRequestsClient({ initialRequests, totalCount, limit }: Props) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<"all" | "support" | "complaint">('all')
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "in-progress" | "resolved">('all')
  const [detail, setDetail] = useState<ServerRequest | null>(null)
  const [requests, setRequests] = useState<ServerRequest[]>(initialRequests)

  // Poll for new requests; sync local state when the server sends fresh data
  // and announce records we haven't seen in this session. Compared by highest
  // known id so "Load older" pages don't announce old requests as new.
  useAutoRefresh()
  const maxKnownRequestId = useRef<number | null>(null)
  useEffect(() => {
    setRequests(initialRequests)

    const previousMax = maxKnownRequestId.current
    maxKnownRequestId.current = Math.max(0, ...initialRequests.map((r) => r.id))
    if (previousMax === null) return

    const fresh = initialRequests.filter((r) => r.id > previousMax)
    if (fresh.length === 1) {
      toast.info(`Yeni ${TYPE_LABELS[fresh[0].requestType]?.toLocaleLowerCase('tr-TR') ?? 'talep'} — Oda ${fresh[0].roomNumber || '?'}`, {
        description: fresh[0].subject,
      })
    } else if (fresh.length > 1) {
      toast.info(`${fresh.length} yeni destek talebi geldi`)
    }
  }, [initialRequests])
  const [saving, setSaving] = useState(false)
  const [staffResponseText, setStaffResponseText] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<"open" | "in-progress" | "resolved">('open')
  const [imagePreview, setImagePreview] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return requests.filter((r) => {
      if (typeFilter !== 'all' && r.requestType !== typeFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (!q) return true
      return (
        r.guestName.toLowerCase().includes(q) ||
        r.roomNumber.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.message.toLowerCase().includes(q)
      )
    })
  }, [requests, search, typeFilter, statusFilter])

  const grouped = useMemo(() => {
    const groups = new Map<string, ServerRequest[]>()
    for (const request of filtered) {
      const createdValue = request.createdAtFormatted ?? String(request.createdAt)
      const key = formatGroupDate(createdValue)
      const existing = groups.get(key) ?? []
      existing.push(request)
      groups.set(key, existing)
    }
    return Array.from(groups.entries())
  }, [filtered])

  async function saveResponse(id: number, staffResponse: string, status: string): Promise<ServerRequest | null> {
    setSaving(true)
    try {
      const updated = await updateGuestSupportRequest(id, { staffResponse, status })
      if (!updated) throw new Error('Destek talebi bulunamadı')
      const normalized: ServerRequest = {
        ...updated,
        createdAtFormatted: new Date(updated.createdAt).toLocaleString('tr-TR'),
      }
      setRequests((prev) => prev.map((item) => (item.id === normalized.id ? normalized : item)))
      setDetail(normalized)
      setStaffResponseText(normalized.staffResponse ?? '')
      setSelectedStatus((normalized.status as any) ?? 'open')
      return normalized
    } catch (error) {
      console.error(error)
      toast.error('Yanıt kaydedilemedi')
      return null
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">Destek Talepleri</h1>
          <p className="text-sm text-muted-foreground">QR destek formundan gelen misafir destek talepleri ve şikayetler.</p>
        </div>

        <div className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Misafir, oda, konu veya mesaj ara..."
              className="pl-9"
            />
          </div>
          <Button
            size="sm"
            onClick={async () => {
              try {
                const res = await fetch('/api/admin/support-requests/export')
                if (!res.ok) throw new Error('Rapor oluşturulamadı')
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'destek-talepleri.xlsx'
                document.body.appendChild(a)
                a.click()
                a.remove()
                URL.revokeObjectURL(url)
                toast.success('Excel raporu indirildi')
              } catch (error) {
                toast.error((error as Error).message || 'Rapor oluşturulamadı')
              }
            }}
          >
            Excel İndir
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Select onValueChange={(value) => setTypeFilter(value as any)}>
            <SelectTrigger className="w-40 h-8">
              <SelectValue placeholder="Tür: Tümü" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tümü</SelectItem>
              <SelectItem value="support">Destek</SelectItem>
              <SelectItem value="complaint">Şikayet</SelectItem>
            </SelectContent>
          </Select>

          <Select onValueChange={(value) => setStatusFilter(value as any)}>
            <SelectTrigger className="w-44 h-8">
              <SelectValue placeholder="Durum: Tümü" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tümü</SelectItem>
              <SelectItem value="open">Açık</SelectItem>
              <SelectItem value="in-progress">İşlemde</SelectItem>
              <SelectItem value="resolved">Çözüldü</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">Toplam {requests.length}</Badge>
          <Badge variant="outline">Filtrelenen {filtered.length}</Badge>
        </div>
      </div>

      <div className="space-y-6">
        {grouped.length ? grouped.map(([dateKey, entries]) => {
          const groupDate = entries[0]?.createdAtFormatted ?? String(entries[0]?.createdAt ?? dateKey)
          return (
            <section key={dateKey} className="space-y-3 rounded-2xl border border-border/60 bg-muted/10 p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold sm:text-lg">{dateKey}</h2>
                  <p className="text-xs text-muted-foreground sm:text-sm">{entries.length} kayıt · Son {formatCreatedAt(groupDate)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="gap-1.5">
                    <Clock3 className="size-3.5" />
                    {dateKey}
                  </Badge>
                  <Badge variant="secondary">{entries.length} kayıt</Badge>
                </div>
              </div>

              <div className="space-y-3">
                {entries.map((request) => (
                  <SupportRequestCard
                    key={request.id}
                    request={request}
                    onOpen={(item) => {
                      setDetail(item)
                      setStaffResponseText(item.staffResponse ?? '')
                      setSelectedStatus((item.status as any) ?? 'open')
                    }}
                    onPreviewAttachment={(imageUrl) => setImagePreview(imageUrl)}
                  />
                ))}
              </div>
            </section>
          )
        }) : (
          <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">
            <MessageSquareText className="mx-auto mb-2 size-5" />
            <p>Aramanızla eşleşen destek talebi bulunamadı.</p>
          </div>
        )}
      </div>

      {totalCount > initialRequests.length && (
        <div className="flex items-center justify-center gap-3">
          <span className="text-sm text-muted-foreground">
            Toplam {totalCount} talebin son {initialRequests.length} kaydı gösteriliyor
          </span>
          <Button variant="outline" size="sm" onClick={() => router.replace(`?limit=${limit + 100}`)}>
            Daha eskileri yükle
          </Button>
        </div>
      )}

      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        {detail && (
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{detail.subject}</DialogTitle>
              <DialogDescription>
                {TYPE_LABELS[detail.requestType] ?? detail.requestType} · {detail.issueCategory} · Oda {detail.roomNumber || '—'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">Mesaj</p>
                <p className="text-sm">{detail.message}</p>
              </div>

              {detail.imageUrl && (
                <div>
                  <p className="text-sm text-muted-foreground">Ek</p>
                  <img
                    src={detail.imageUrl}
                    alt="ek görsel"
                    className="max-h-48 rounded-md cursor-pointer"
                    onClick={() => setImagePreview(detail.imageUrl)}
                  />
                </div>
              )}

              <Separator />

              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Talep Bilgileri</p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Tür</dt>
                  <dd>{TYPE_LABELS[detail.requestType] ?? detail.requestType}</dd>
                  <dt className="text-muted-foreground">Durum</dt>
                  <dd>{STATUS_LABELS[detail.status] ?? detail.status}</dd>
                  <dt className="text-muted-foreground">Oluşturulma</dt>
                  <dd>{detail.createdAtFormatted ?? formatCreatedAt(String(detail.createdAt))}</dd>
                  <dt className="text-muted-foreground">Oda</dt>
                  <dd>{detail.roomNumber || '—'}</dd>
                </dl>
              </div>

              <Separator />

              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Personel Yanıtı</p>
                <Textarea value={staffResponseText} onChange={(event) => setStaffResponseText(event.target.value)} id="staffResponse" />
                <div className="mt-2 flex items-center gap-2">
                  <Select value={selectedStatus} onValueChange={(value) => setSelectedStatus(value as any)}>
                    <SelectTrigger className="w-44 h-8">
                      <SelectValue placeholder={STATUS_LABELS[selectedStatus] ?? selectedStatus} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Açık</SelectItem>
                      <SelectItem value="in-progress">İşlemde</SelectItem>
                      <SelectItem value="resolved">Çözüldü</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setDetail(null)}>Kapat</Button>
              <Button
                onClick={async () => {
                  const updated = await saveResponse(detail.id, staffResponseText, selectedStatus)
                  if (updated) setDetail(null)
                }}
                disabled={saving}
              >
                {saving ? 'Kaydediliyor…' : 'Yanıtı Kaydet'}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!imagePreview} onOpenChange={(open) => !open && setImagePreview(null)}>
        {imagePreview && (
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>Ek Önizleme</DialogTitle>
              <DialogDescription>
                Önizlemeyi kapatmak için dışarıya tıklayın veya Escape tuşuna basın.
              </DialogDescription>
            </DialogHeader>
            <img src={imagePreview} alt="önizleme" className="mx-auto max-h-[80vh] w-auto" />
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
