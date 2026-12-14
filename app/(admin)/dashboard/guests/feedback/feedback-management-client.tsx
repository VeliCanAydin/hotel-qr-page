'use client'

import { useMemo, useState } from 'react'
import { format, isToday, parseISO, isValid } from 'date-fns'
import { tr } from 'date-fns/locale'
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  MessageSquareText,
  Search,
  Star,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { isFeedbackPendingFollowUp } from '@/lib/metrics'
import { updateGuestFeedbackFollowUp, type GuestFeedback } from '@/lib/actions/feedback'

const TRIP_TYPE_LABELS: Record<string, string> = {
  business: 'İş',
  leisure: 'Tatil',
  family: 'Aile',
  solo: 'Tek Kişilik',
  couple: 'Çift',
}

function formatDateLabel(date: Date) {
  return isToday(date) ? 'Bugün' : format(date, 'd MMMM yyyy, EEEE', { locale: tr })
}

function formatDateTime(date: Date) {
  return `${format(date, 'dd.MM.yyyy', { locale: tr })} · ${format(date, 'HH:mm', { locale: tr })}`
}

function formatStayDate(value: string) {
  if (!value.trim()) {
    return '—'
  }

  const parsed = parseISO(value)
  if (!isValid(parsed)) {
    return value
  }

  return format(parsed, 'dd.MM.yyyy', { locale: tr })
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)

  if (!parts.length) {
    return 'M'
  }

  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function truncateText(value: string, maxLength: number) {
  const text = value.trim()

  if (!text) {
    return ''
  }

  if (text.length <= maxLength) {
    return text
  }

  return `${text.slice(0, maxLength - 1).trimEnd()}…`
}

function renderStars(value: number) {
  return Array.from({ length: 5 }, (_, index) => (
    <Star
      key={index}
      className={cn(
        'size-3.5',
        index < value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'
      )}
    />
  ))
}

function scoreTone(value: number) {
  if (value <= 2) {
    return 'bg-destructive/10 text-destructive border-destructive/20'
  }

  if (value === 3) {
    return 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300'
  }

  return 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300'
}

function FeedbackRow({
  feedback,
  onUpdated,
}: {
  feedback: GuestFeedback
  onUpdated: (updated: GuestFeedback) => void
}) {
  const [noteDraft, setNoteDraft] = useState(feedback.staffActionNote)
  const [prevStaffActionNote, setPrevStaffActionNote] = useState(feedback.staffActionNote)
  const [saving, setSaving] = useState(false)

  if (prevStaffActionNote !== feedback.staffActionNote) {
    setPrevStaffActionNote(feedback.staffActionNote)
    setNoteDraft(feedback.staffActionNote)
  }

  const guestLabel = feedback.guestName || 'İsimsiz misafir'
  const contactLabel = [feedback.roomNumber && `Oda ${feedback.roomNumber}`, feedback.email].filter(Boolean).join(' · ')
  const tripLabel = feedback.tripType ? TRIP_TYPE_LABELS[feedback.tripType] ?? feedback.tripType : 'Belirtilmemiş'
  const pendingFollowUp = isFeedbackPendingFollowUp(feedback)
  const positivePreview = truncateText(feedback.positive, 110) || 'Olumlu not eklenmedi.'
  const negativePreview = truncateText(feedback.negative, 110) || 'Sorun bildirilmedi.'
  const initials = getInitials(guestLabel)
  const stayFromLabel = formatStayDate(feedback.stayFrom)
  const stayToLabel = formatStayDate(feedback.stayTo)

  async function handleSaveFollowUp() {
    setSaving(true)
    const promise = updateGuestFeedbackFollowUp(feedback.id, {
      staffActionNote: noteDraft,
    }).then((updated) => {
      if (!updated) {
        throw new Error('Geri bildirim kaydı bulunamadı')
      }
      onUpdated(updated)
      return updated
    })

    toast.promise(promise, {
      loading: 'Takip notu kaydediliyor…',
      success: 'Takip notu kaydedildi',
      error: (err) => (err instanceof Error ? err.message : 'Takip notu kaydedilemedi'),
    })

    try {
      await promise
    } catch {
      // handled by toast.promise
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="group rounded-xl border border-border/70 bg-card/80 shadow-sm transition-shadow open:shadow-md">
      <summary className="cursor-pointer list-none p-4 outline-none">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {initials}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base leading-none">{guestLabel}</CardTitle>
                  {feedback.roomNumber ? <Badge variant="outline">Oda {feedback.roomNumber}</Badge> : null}
                  <Badge variant="secondary" className="gap-1.5">
                    <CalendarDays className="size-3.5" />
                    {tripLabel}
                  </Badge>
                  <Badge variant="outline" className="gap-1.5">
                    <UsersRound className="size-3.5" />
                    {feedback.consent ? 'Onaylı' : 'Gizli'}
                  </Badge>
                  {feedback.staffResponseAt ? (
                    <Badge
                      variant="outline"
                      className="gap-1.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="size-3.5" />
                      Takip Edildi{feedback.staffResponseBy ? ` · ${feedback.staffResponseBy}` : ''}
                    </Badge>
                  ) : pendingFollowUp ? (
                    <Badge variant="destructive">Takip Gerekli</Badge>
                  ) : null}
                </div>

                <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm">
                  {contactLabel ? <span>{contactLabel}</span> : null}
                  {(feedback.stayFrom || feedback.stayTo) ? (
                    <span>
                      Konaklama {stayFromLabel}{feedback.stayTo ? ` → ${stayToLabel}` : ''}
                    </span>
                  ) : null}
                </CardDescription>

                <div className="grid gap-2 md:grid-cols-2">
                  <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/5 px-3 py-2">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                      Olumlu
                    </div>
                    <p className="mt-1 truncate text-sm text-foreground/90" title={feedback.positive.trim()}>
                      {positivePreview}
                    </p>
                  </div>
                  <div className="rounded-lg border border-destructive/15 bg-destructive/5 px-3 py-2">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-destructive">
                      Dikkat
                    </div>
                    <p className="mt-1 truncate text-sm text-foreground/90" title={feedback.negative.trim()}>
                      {negativePreview}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 lg:flex-col lg:items-end lg:gap-2">
            <Badge variant="outline" className={cn('gap-1.5 font-semibold', scoreTone(feedback.overallRating))}>
              <Star className="size-3.5 fill-current" />
              {feedback.overallRating}/5
            </Badge>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock3 className="size-3.5" />
              <span>{formatDateTime(feedback.createdAt)}</span>
            </div>
            <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
          </div>
        </div>
      </summary>

      <CardContent className="space-y-4 border-t px-4 pb-4 pt-0 sm:px-5">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[
            ['Temizlik', feedback.cleanlinessRating],
            ['Personel', feedback.staffRating],
            ['Konfor', feedback.comfortRating],
            ['Fiyat / Performans', feedback.valueRating],
            ['Yiyecek & İçecek', feedback.foodRating],
            ['NPS', feedback.npsScore ?? null],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border bg-muted/20 px-3 py-2">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                {value === null ? (
                  <span className="text-muted-foreground">Değerlendirilmedi</span>
                ) : label === 'NPS' ? (
                  <span>{value}/10</span>
                ) : (
                  <>
                    <span>{value}/5</span>
                    <span className="flex items-center gap-0.5">{renderStars(value as number)}</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border bg-emerald-500/5 p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Olumlu Yorumun Tamamı
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground/90">
              {feedback.positive.trim() || 'Olumlu not eklenmedi.'}
            </p>
          </div>
          <div className="rounded-lg border bg-destructive/5 p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-destructive">
              Dikkat Notunun Tamamı
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground/90">
              {feedback.negative.trim() || 'Sorun bildirilmedi.'}
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Takip ve Dahili Aksiyon Notu
            </div>
            {feedback.staffResponseAt ? (
              <span className="text-xs text-muted-foreground">
                Takip edildi{feedback.staffResponseBy ? ` · ${feedback.staffResponseBy}` : ''} · {formatDateTime(new Date(feedback.staffResponseAt))}
              </span>
            ) : null}
          </div>
          <Textarea
            value={noteDraft}
            onChange={(event) => setNoteDraft(event.target.value)}
            placeholder="Dahili takip aksiyonlarını, oda iletişimini veya çözüm notlarını kaydedin…"
            rows={3}
            maxLength={4000}
            disabled={saving}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              onClick={handleSaveFollowUp}
              disabled={saving}
            >
              {saving ? 'Kaydediliyor…' : feedback.staffResponseAt ? 'Takibi Güncelle' : 'Takip Edildi Olarak İşaretle'}
            </Button>
          </div>
        </div>
      </CardContent>
    </details>
  )
}

export default function FeedbackManagementClient({ initialFeedbacks }: { initialFeedbacks: GuestFeedback[] }) {
  const [feedbacks, setFeedbacks] = useState<GuestFeedback[]>(initialFeedbacks)
  const [prevInitialFeedbacks, setPrevInitialFeedbacks] = useState<GuestFeedback[]>(initialFeedbacks)
  const [search, setSearch] = useState('')

  if (prevInitialFeedbacks !== initialFeedbacks) {
    setPrevInitialFeedbacks(initialFeedbacks)
    setFeedbacks(initialFeedbacks)
  }

  const filteredFeedbacks = useMemo(() => {
    const query = search.trim().toLowerCase()

    if (!query) {
      return feedbacks
    }

    return feedbacks.filter((feedback) => {
      const haystack = [
        feedback.guestName,
        feedback.email,
        feedback.roomNumber,
        feedback.tripType,
        feedback.tripType ? TRIP_TYPE_LABELS[feedback.tripType] ?? '' : '',
        feedback.positive,
        feedback.negative,
        feedback.stayFrom,
        feedback.stayTo,
      ]
        .join(' ')
        .toLowerCase()

      return haystack.includes(query)
    })
  }, [feedbacks, search])

  const groupedFeedbacks = useMemo(() => {
    const groups = new Map<string, GuestFeedback[]>()

    for (const feedback of filteredFeedbacks) {
      const key = format(feedback.createdAt, 'yyyy-MM-dd')
      const existing = groups.get(key) ?? []
      existing.push(feedback)
      groups.set(key, existing)
    }

    return Array.from(groups.entries())
  }, [filteredFeedbacks])

  const totalCount = feedbacks.length
  const todayCount = feedbacks.filter((feedback) => isToday(feedback.createdAt)).length
  const averageRating = totalCount
    ? (feedbacks.reduce((sum, feedback) => sum + feedback.overallRating, 0) / totalCount).toFixed(1)
    : '0.0'
  const followUpCount = feedbacks.filter(isFeedbackPendingFollowUp).length

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">Misafir Geri Bildirimleri</h1>
          <p className="text-sm text-muted-foreground">
            QR geri bildirim formundan gelen günlük puanlamalar ve misafir notları.
          </p>
        </div>

        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Misafir, oda, e-posta veya yorum ara..."
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={async () => {
              try {
                const res = await fetch('/api/admin/guest-feedback/report')
                if (!res.ok) throw new Error('Rapor oluşturulamadı')
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `misafir-geri-bildirim-raporu.xlsx`
                document.body.appendChild(a)
                a.click()
                a.remove()
                URL.revokeObjectURL(url)
                toast.success('Excel raporu indirildi')
              } catch (err) {
                toast.error((err as Error).message || 'Rapor oluşturulamadı')
              }
            }}
          >
            Excel İndir
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Toplam Geri Bildirim', value: totalCount, description: 'Gönderilen tüm değerlendirmeler' },
          { label: 'Bugün', value: todayCount, description: 'Bugün gönderilen geri bildirimler' },
          { label: 'Ortalama Puan', value: averageRating, description: 'Tüm misafirlerin genel puanı' },
          { label: 'Takip Gerekli', value: followUpCount, description: 'Düşük puanlar veya olumsuz notlar' },
        ].map((stat) => (
          <Card key={stat.label} className="border-border/70 bg-card/80">
            <CardHeader className="pb-2">
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">{stat.value}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">{stat.description}</CardContent>
          </Card>
        ))}
      </div>

      <Separator />

      <div className="space-y-6">
        {groupedFeedbacks.length ? (
          groupedFeedbacks.map(([dateKey, entries]) => {
            const groupDate = entries[0]?.createdAt ?? new Date(dateKey)
            const groupAverage = (entries.reduce((sum, feedback) => sum + feedback.overallRating, 0) / entries.length).toFixed(1)

            return (
              <section key={dateKey} className="space-y-3 rounded-2xl border border-border/60 bg-muted/10 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold sm:text-lg">{formatDateLabel(groupDate)}</h2>
                    <p className="text-xs text-muted-foreground sm:text-sm">
                      {entries.length} kayıt · Ortalama {groupAverage}/5
                    </p>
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
                  {entries.map((feedback) => (
                    <FeedbackRow
                      key={feedback.id}
                      feedback={feedback}
                      onUpdated={(updated) =>
                        setFeedbacks((prev) =>
                          prev.map((item) => (item.id === updated.id ? updated : item))
                        )
                      }
                    />
                  ))}
                </div>
              </section>
            )
          })
        ) : (
          <Card className="border-dashed">
            <CardContent className="flex min-h-40 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <MessageSquareText className="size-5" />
              <p>Aramanızla eşleşen geri bildirim bulunamadı.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
