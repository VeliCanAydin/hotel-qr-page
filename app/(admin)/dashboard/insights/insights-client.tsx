'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Loader2,
  QrCode,
  Send,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Wrench,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { QrGeneratorCard } from '@/components/admin/qr-generator-card'
import { updateGuestFeedbackFollowUp } from '@/lib/actions/feedback'
import { generateAndCacheWeeklySummary } from '@/lib/actions/insights'
import type { InsightsData, RecoveryFeedbackItem } from '@/lib/queries/admin-insights'
import type { WeeklyAiSummary } from '@/lib/insights'

const CATEGORY_AVERAGE_LABELS: Record<string, string> = {
  cleanliness: 'Temizlik',
  staff: 'Personel',
  comfort: 'Konfor',
  value: 'Fiyat / Performans',
  food: 'Yiyecek & İçecek',
}

const TRIP_TYPE_LABELS: Record<string, string> = {
  business: 'İş',
  leisure: 'Tatil',
  family: 'Aile',
  solo: 'Tek Kişilik',
  couple: 'Çift',
  unspecified: 'Belirtilmemiş',
}

const CANCELLED_BY_LABELS: Record<string, string> = {
  guest: 'Misafir',
  staff: 'Personel',
  admin: 'Personel',
  system: 'Sistem',
}

const FUNNEL_STEP_LABELS: Record<string, string> = {
  rs_menu_view: 'Oda Servisi Açıldı',
  rs_cart_add: 'Sepete Eklendi',
  rs_checkout_click: 'Sipariş Ver Tıklandı',
  rs_order_db: 'Oluşturulan Siparişler',
  spa_view: 'Spa Sayfası Görüntülendi',
  spa_detail: 'Bakım Detayı Açıldı',
  spa_reserve_open: 'Rezervasyon Paneli Açıldı',
  spa_contact_click: 'Telefon / WhatsApp Tıklandı',
  restaurant_view: 'Restoranlar Görüntülendi',
  restaurant_detail: 'Restoran Detayı Açıldı',
  restaurant_reserve_open: 'Rezervasyon Paneli Açıldı',
  restaurant_contact_click: 'Telefon / WhatsApp Tıklandı',
}

const AI_TOPIC_LABELS: Record<string, { label: string; actionLabel: string }> = {
  wifi: { label: 'Wi-Fi ve İnternet', actionLabel: 'Otel Bilgilerini Düzenle' },
  transfer: { label: 'Havalimanı ve Transfer', actionLabel: 'Çevre Rehberini Düzenle' },
  pool_beach: { label: 'Havuz ve Plaj', actionLabel: 'Plaj ve Havuzları Düzenle' },
  spa_wellness: { label: 'Spa ve Wellness', actionLabel: 'Spa Bilgilerini Düzenle' },
  dining_bars: { label: 'Restoranlar ve Barlar', actionLabel: 'Restoranları Düzenle' },
  kids: { label: 'Çocuk Kulübü ve Aile', actionLabel: 'Çocuk Bakımını Düzenle' },
  room_service: { label: 'Oda Servisi ve Havlular', actionLabel: 'Oda Servisini Düzenle' },
  checkout_policy: { label: 'Giriş / Çıkış Kuralları', actionLabel: 'Kuralları Düzenle' },
  allergen: { label: 'Alerjenler ve Beslenme', actionLabel: 'Menüleri İncele' },
  events: { label: 'Etkinlikler ve Eğlence', actionLabel: 'Etkinlikleri Yönet' },
  other: { label: 'Genel Sorular', actionLabel: 'Misafir Bildirimi Gönder' },
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null
  const positive = delta >= 0
  return (
    <Badge
      variant="outline"
      className={
        positive
          ? 'gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          : 'gap-1 border-destructive/30 bg-destructive/10 text-destructive'
      }
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? `+${delta}%` : `${delta}%`}
    </Badge>
  )
}

function formatSla(minutes: number | null): string {
  if (minutes === null) return '—'
  if (minutes < 60) return `${minutes} dk`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h} sa ${m} dk` : `${h} sa`
}

function RecoveryFeedbackCard({
  item,
  canSendNotifications,
  canManageFeedback,
  onResolved,
}: {
  item: RecoveryFeedbackItem
  canSendNotifications: boolean
  canManageFeedback: boolean
  onResolved: (id: number) => void
}) {
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState(item.staffActionNote)
  const [saving, setSaving] = useState(false)

  async function handleResolve() {
    setSaving(true)
    try {
      const updated = await updateGuestFeedbackFollowUp(item.id, {
        staffActionNote: note.trim() || 'Konaklayan misafirle takip görüşmesi yapıldı',
      })
      if (!updated) throw new Error('Geri bildirim bulunamadı')
      toast.success(`Oda ${item.roomNumber} takip edildi olarak işaretlendi`)
      onResolved(item.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Takip kaydedilemedi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              Oda {item.roomNumber} · {item.guestName}
            </span>
            <Badge variant="destructive" className="gap-1">
              <Star className="h-3 w-3 fill-current" />
              {item.overallRating}/5
            </Badge>
            <Badge
              variant="outline"
              className={
                item.nightsLeft <= 1
                  ? 'border-destructive/40 bg-destructive/10 text-destructive font-semibold'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              }
            >
              {item.nightsLeft === 0
                ? 'Bugün çıkış yapıyor'
                : item.nightsLeft === 1
                  ? 'Yarın çıkış yapıyor'
                  : `${item.nightsLeft} gece kaldı`}
            </Badge>
          </div>
          {item.negative.trim() && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{item.negative}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSendNotifications && (
            <Button asChild size="sm" variant="outline">
              <Link
                href={`/dashboard/guests/notifications?target=${encodeURIComponent(item.reservationCode)}&preset=recovery`}
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Kurtarma Bildirimi
              </Link>
            </Button>
          )}
          {canManageFeedback && (
            <Button
              type="button"
              size="sm"
              variant={noteOpen ? 'secondary' : 'default'}
              onClick={() => setNoteOpen((v) => !v)}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              {noteOpen ? 'İptal' : 'Takip Et'}
            </Button>
          )}
        </div>
      </div>

      {noteOpen && (
        <div className="space-y-2 border-t pt-3">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Misafir İlişkileri hangi aksiyonu aldı? (örn. oda arandı, meyve sepeti gönderildi, klima sorunu giderildi)"
            rows={2}
            disabled={saving}
          />
          <div className="flex justify-end">
            <Button type="button" size="sm" onClick={handleResolve} disabled={saving}>
              {saving ? 'Kaydediliyor…' : 'Takip Edildi Olarak İşaretle'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function FunnelCard({
  title,
  description,
  steps,
}: {
  title: string
  description: string
  steps: Array<{ key: string; label: string; count: number; conversionPct: number }>
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {steps.map((step) => (
          <div key={step.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{FUNNEL_STEP_LABELS[step.key] ?? step.label}</span>
              <span className="tabular-nums text-muted-foreground">
                {step.count} · %{step.conversionPct}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.max(step.count > 0 ? 4 : 0, step.conversionPct)}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export default function InsightsClient({
  data,
  initialTab,
  canSendNotifications,
  canManageFeedback,
  canManageRoomService,
}: {
  data: InsightsData
  initialTab: 'radar' | 'operations' | 'qr'
  canSendNotifications: boolean
  canManageFeedback: boolean
  canManageRoomService: boolean
}) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'radar' | 'operations' | 'qr'>(initialTab)
  const [resolvedFeedbackIds, setResolvedFeedbackIds] = useState<Set<number>>(new Set())
  const [aiSummary, setAiSummary] = useState<WeeklyAiSummary | null>(data.weeklyAiSummary)
  const [generatingAi, setGeneratingAi] = useState(false)

  const recoveryFeedbacks = data.radar.recoveryFeedbacks.filter(
    (f) => !resolvedFeedbackIds.has(f.id)
  )
  const radarCount =
    recoveryFeedbacks.length +
    data.radar.recoveryComplaints.length +
    data.radar.slaAlerts.length

  function switchRange(nextRange: 7 | 30) {
    router.push(`/dashboard/insights?range=${nextRange}&tab=${activeTab}`)
  }

  async function handleCopyExecutiveSummary() {
    const aiBlock = aiSummary
      ? `\n\nAI Yorum Temaları (${aiSummary.weekKey}):\n${aiSummary.executiveBrief}\n• Öne Çıkan Övgüler: ${aiSummary.topPraise.join(' | ')}\n• Öne Çıkan Şikayetler: ${aiSummary.topComplaints.join(' | ')}\n• Önerilen Aksiyonlar: ${aiSummary.recommendedActions.join(' | ')}`
      : ''
    try {
      await navigator.clipboard.writeText(`${data.ruleBasedSummaryText}${aiBlock}`)
      toast.success('Yönetici özeti panoya kopyalandı')
    } catch {
      toast.error('Özet kopyalanamadı')
    }
  }

  async function handleGenerateAiSummary() {
    setGeneratingAi(true)
    try {
      const result = await generateAndCacheWeeklySummary()
      if ('error' in result) {
        toast.info(result.error)
        return
      }
      setAiSummary(result.summary)
      toast.success('Haftalık AI yorum özeti güncellendi')
    } catch {
      toast.error('AI özeti oluşturulamadı')
    } finally {
      setGeneratingAi(false)
    }
  }

  const maxHourly = Math.max(1, ...(data.orders?.hourly.map((h) => h.count) ?? [1]))
  const maxSupportCat = Math.max(1, ...(data.support?.categories.map((c) => c.count) ?? [1]))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Operasyonel Analizler</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Aksiyon odaklı servis kurtarma uyarıları, SLA ve gelir özeti ile QR etkileşimi.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 p-1 self-start">
          <Button
            type="button"
            size="sm"
            variant={data.rangeDays === 7 ? 'default' : 'ghost'}
            onClick={() => switchRange(7)}
          >
            Son 7 gün
          </Button>
          <Button
            type="button"
            size="sm"
            variant={data.rangeDays === 30 ? 'default' : 'ghost'}
            onClick={() => switchRange(30)}
          >
            Son 30 gün
          </Button>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as 'radar' | 'operations' | 'qr')}
        className="space-y-6"
      >
        <TabsList className="grid w-full max-w-xl grid-cols-3">
          <TabsTrigger value="radar" className="gap-2">
            <Flame className="h-4 w-4" />
            Aksiyon Radarı
            {radarCount > 0 && (
              <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                {radarCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="operations" className="gap-2">
            <TrendingUp className="h-4 w-4" />
            Operasyon
          </TabsTrigger>
          <TabsTrigger value="qr" className="gap-2">
            <QrCode className="h-4 w-4" />
            QR ve Huniler
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ACTION RADAR */}
        <TabsContent value="radar" className="space-y-6">
          {radarCount === 0 && data.radar.roomHotspots.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <p className="font-medium">Her şey yolunda — şu anda acil bir durum yok</p>
                <p className="text-sm text-muted-foreground max-w-md">
                  Memnuniyetsiz konaklayan misafir, geciken sipariş/talep veya tekrarlayan oda arızası tespit edilmedi.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* In-House Service Recovery */}
              {(recoveryFeedbacks.length > 0 || data.radar.recoveryComplaints.length > 0) && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-destructive" />
                        Konaklayan Misafir Servis Kurtarma
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Düşük puan veren veya açık şikayeti bulunan konaklayan misafirler — en yakın çıkış tarihine göre sıralıdır.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {recoveryFeedbacks.map((item) => (
                      <RecoveryFeedbackCard
                        key={`fb-${item.id}`}
                        item={item}
                        canSendNotifications={canSendNotifications}
                        canManageFeedback={canManageFeedback}
                        onResolved={(id) =>
                          setResolvedFeedbackIds((prev) => new Set(prev).add(id))
                        }
                      />
                    ))}

                    {data.radar.recoveryComplaints.map((comp) => (
                      <div key={`comp-${comp.id}`} className="rounded-xl border bg-card p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">
                                {comp.roomNumber ? `Oda ${comp.roomNumber} · ` : ''}
                                {comp.guestName}
                              </span>
                              <Badge variant="destructive">Şikayet</Badge>
                              <Badge variant="outline">{comp.issueCategory}</Badge>
                              {comp.nightsLeft !== null && (
                                <Badge variant="secondary">
                                  {comp.nightsLeft <= 1
                                    ? 'Yakında çıkış yapıyor'
                                    : `${comp.nightsLeft} gece kaldı`}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm font-medium">{comp.subject}</p>
                            <p className="text-sm text-muted-foreground line-clamp-2">{comp.message}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {canSendNotifications && comp.reservationCode && (
                              <Button asChild size="sm" variant="outline">
                                <Link
                                  href={`/dashboard/guests/notifications?target=${encodeURIComponent(comp.reservationCode)}&preset=recovery`}
                                >
                                  <Send className="h-3.5 w-3.5 mr-1.5" />
                                  Kurtarma Bildirimi
                                </Link>
                              </Button>
                            )}
                            <Button asChild size="sm">
                              <Link href="/dashboard/guests/support-requests">
                                Talebi Aç
                                <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                              </Link>
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* SLA Breach Alerts */}
              {data.radar.slaAlerts.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4 text-amber-500" />
                    SLA Bekleme Uyarıları
                  </h2>
                  <div className="grid gap-3 md:grid-cols-2">
                    {data.radar.slaAlerts.map((alert) => (
                      <Link key={`${alert.kind}-${alert.id}`} href={alert.href}>
                        <Card className="hover:bg-accent/40 transition-colors">
                          <CardContent className="flex items-center justify-between p-4">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline">Oda {alert.roomNumber}</Badge>
                                <span className="text-sm font-medium">{alert.label}</span>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {alert.kind === 'order'
                                  ? 'Bekleyen oda servisi siparişi (>30 dk)'
                                  : 'Yanıtlanmamış destek talebi (>2 sa)'}
                              </p>
                            </div>
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                              {formatSla(alert.elapsedMinutes)}
                            </Badge>
                          </CardContent>
                        </Card>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Recurring Room & Floor Hotspots */}
              {data.radar.roomHotspots.length > 0 && (
                <section className="space-y-3">
                  <div>
                    <h2 className="text-base font-semibold flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-blue-500" />
                      Tekrarlayan Oda ve Kat Arızaları (Son 14 gün)
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      2 veya daha fazla destek talebi açılan odalar ve katlar — önleyici bakım kontrolleri için idealdir.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.radar.roomHotspots.map((spot) => (
                      <Card key={spot.roomNumber}>
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">
                              Oda {spot.roomNumber}
                              {spot.floor !== null ? ` · ${spot.floor}. Kat` : ''}
                            </span>
                            <Badge variant="destructive">{spot.count} talep</Badge>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {spot.categories.map((cat) => (
                              <Badge key={cat} variant="secondary" className="text-xs">
                                {cat}
                              </Badge>
                            ))}
                          </div>
                          <Button asChild size="sm" variant="outline" className="w-full mt-1">
                            <Link href="/dashboard/guests/support-requests">
                              Destek Kayıtlarını İncele
                              <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                            </Link>
                          </Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </TabsContent>

        {/* TAB 2: OPERATIONS & SATISFACTION */}
        <TabsContent value="operations" className="space-y-6">
          {/* Hybrid Executive Weekly Summary */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Yönetici Özeti ({data.weekKey})
                </CardTitle>
                <CardDescription>
                  Anlık kural tabanlı metrikler + yazılı yorumların isteğe bağlı AI özeti (haftalık önbelleklenir).
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={handleCopyExecutiveSummary}>
                  <Copy className="h-3.5 w-3.5 mr-1.5" />
                  Özeti Kopyala
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleGenerateAiSummary}
                  disabled={generatingAi}
                >
                  {generatingAi ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {aiSummary ? 'AI Özetini Yenile' : 'AI Yorum Özeti Üret'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <pre className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed font-sans">
                {data.ruleBasedSummaryText}
              </pre>

              {aiSummary ? (
                <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      AI Yorum Sentezi ({aiSummary.reviewCount} yorum/şikayet)
                    </span>
                    <span>
                      Önbellekte · {aiSummary.provider} ·{' '}
                      {new Date(aiSummary.generatedAt).toLocaleString('tr-TR', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-sm">{aiSummary.executiveBrief}</p>
                  <div className="grid gap-3 md:grid-cols-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">Öne Çıkan Övgüler</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {aiSummary.topPraise.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-destructive">Öne Çıkan Şikayetler</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {aiSummary.topComplaints.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-primary">Önerilen Aksiyonlar</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {aiSummary.recommendedActions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : !data.aiSummaryConfigured ? (
                <p className="text-xs text-muted-foreground">
                  İpucu: Tek tıkla çok dilli yorum özetlemeyi etkinleştirmek için{' '}
                  <code className="font-mono">.env.local</code> dosyasına{' '}
                  <code className="font-mono">GEMINI_API_KEY</code> veya{' '}
                  <code className="font-mono">OPENAI_API_KEY</code> ekleyin.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* Room Service Operations */}
          {data.orders && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">Oda Servisi Performansı</CardTitle>
                  <CardDescription>Gelir, SLA teslim süreleri, yoğun saatler ve en çok sipariş edilen ürünler</CardDescription>
                </div>
                {canManageRoomService && (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/services/room-service">
                      Menüyü Yönet
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Gelir</span>
                      <DeltaBadge delta={data.orders.revenueDeltaPct} />
                    </div>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      ${data.orders.revenue.toFixed(2)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {data.orders.count} sipariş · Ort. Sepet ${data.orders.avgOrderValue.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <span className="text-xs text-muted-foreground">Ort. Onay Süresi</span>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {formatSla(data.orders.prepSla.avgMinutes)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Medyan {formatSla(data.orders.prepSla.medianMinutes)} ({data.orders.prepSla.count} kayıt)
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <span className="text-xs text-muted-foreground">Ort. Teslimat SLA</span>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {formatSla(data.orders.deliverySla.avgMinutes)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Medyan {formatSla(data.orders.deliverySla.medianMinutes)} ({data.orders.deliverySla.count} kayıt)
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <span className="text-xs text-muted-foreground">İptaller</span>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {data.orders.cancelledCount}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      %{data.orders.cancellationRatePct} iptal oranı
                    </p>
                  </div>
                </div>

                {/* Hourly Demand Bar Chart */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Saatlik Sipariş Dağılımı (Otel Saati)
                  </p>
                  <div className="grid grid-cols-12 sm:grid-cols-24 gap-1 items-end h-24 pt-2">
                    {data.orders.hourly.map((bucket) => (
                      <div
                        key={bucket.hour}
                        className="flex flex-col items-center gap-1 h-full justify-end"
                        title={`${bucket.label}: ${bucket.count} sipariş`}
                      >
                        <div
                          className="w-full rounded-t bg-primary/80 min-h-[2px]"
                          style={{
                            height: `${Math.round((bucket.count / maxHourly) * 100)}%`,
                          }}
                        />
                        {bucket.hour % 3 === 0 && (
                          <span className="text-[10px] text-muted-foreground tabular-nums">
                            {String(bucket.hour).padStart(2, '0')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      En Çok Sipariş Edilen Ürünler
                    </p>
                    {data.orders.topItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Bu dönemde sipariş bulunmuyor.</p>
                    ) : (
                      <div className="space-y-2">
                        {data.orders.topItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                          >
                            <span className="font-medium truncate">{item.name}</span>
                            <span className="text-xs text-muted-foreground tabular-nums shrink-0 ml-2">
                              {item.quantity} adet · ${item.revenue.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      İptal Nedenleri
                    </p>
                    {data.orders.cancellationReasons.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Bu dönemde iptal bulunmuyor.</p>
                    ) : (
                      <div className="space-y-2">
                        {data.orders.cancellationReasons.map((r, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                          >
                            <span className="truncate">{r.reason}</span>
                            <Badge variant="outline" className="shrink-0 ml-2">
                              {CANCELLED_BY_LABELS[r.cancelledBy] ?? r.cancelledBy} · {r.count}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Support & Satisfaction Row */}
          <div className="grid gap-4 lg:grid-cols-2">
            {data.support && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Destek ve Kat Hizmetleri SLA</CardTitle>
                  <CardDescription>
                    {data.support.count} talep · {data.support.resolvedCount} çözüldü
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">Ort. İlk Yanıt</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {formatSla(data.support.firstResponseSla.avgMinutes)}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">Ort. Çözüm Süresi</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {formatSla(data.support.resolutionSla.avgMinutes)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Kategoriye Göre
                    </p>
                    {data.support.categories.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Bu dönemde talep bulunmuyor.</p>
                    ) : (
                      data.support.categories.map((cat) => (
                        <div key={cat.category} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="capitalize">{cat.category.replace(/-/g, ' ')}</span>
                            <span className="tabular-nums text-muted-foreground">{cat.count}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-500"
                              style={{ width: `${Math.round((cat.count / maxSupportCat) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {data.satisfaction && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Misafir Memnuniyeti ve NPS</CardTitle>
                  <CardDescription>
                    Son {data.rangeDays} günde {data.satisfaction.count} değerlendirme
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">Ortalama Puan</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {data.satisfaction.avgRating !== null
                          ? `${data.satisfaction.avgRating.toFixed(1)}/5`
                          : '—'}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">NPS Skoru</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {data.satisfaction.nps.nps !== null
                          ? `${data.satisfaction.nps.nps > 0 ? '+' : ''}${data.satisfaction.nps.nps}`
                          : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Kategori Ortalamaları
                    </p>
                    {data.satisfaction.categoryAverages.map((cat) => (
                      <div key={cat.key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{CATEGORY_AVERAGE_LABELS[cat.key] ?? cat.label}</span>
                          <span className="tabular-nums text-muted-foreground">
                            {cat.avg !== null ? `${cat.avg.toFixed(1)}/5 (${cat.count})` : '—'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-400"
                            style={{ width: `${cat.avg !== null ? Math.round((cat.avg / 5) * 100) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {data.satisfaction.tripTypes.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {data.satisfaction.tripTypes.map((tt) => (
                        <Badge key={tt.tripType} variant="secondary">
                          {TRIP_TYPE_LABELS[tt.tripType] ?? tt.tripType}: {tt.avgRating}/5 ({tt.count})
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* TAB 3: QR, FUNNELS & AI */}
        <TabsContent value="qr" className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            {/* QR Scans */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">En Çok Taranan QR Noktaları</CardTitle>
                <CardDescription>?src=... parametresiyle izlenen taramalar</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.analytics.qrScans.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Henüz etiketli QR taraması yok. Konum takibine başlamak için aşağıdan bir QR kod oluşturup yazdırın.
                  </p>
                ) : (
                  data.analytics.qrScans.map((row) => (
                    <div
                      key={row.source}
                      className="flex items-center justify-between rounded-lg border px-3 py-1.5 text-sm"
                    >
                      <span className="font-mono text-xs">{row.source}</span>
                      <Badge variant="secondary">{row.count}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Top Modules */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">En Çok Ziyaret Edilen Modüller</CardTitle>
                <CardDescription>Oturum bazında tekilleştirilmiş misafir görüntülemeleri</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.analytics.moduleViews.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Bu dönemde modül görüntülemesi kaydedilmedi.</p>
                ) : (
                  data.analytics.moduleViews.map((row) => (
                    <div
                      key={row.path}
                      className="flex items-center justify-between rounded-lg border px-3 py-1.5 text-sm"
                    >
                      <span className="text-xs font-medium">{row.path}</span>
                      <Badge variant="secondary">{row.count}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Guest Languages */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Misafir Dil Dağılımı</CardTitle>
                <CardDescription>Aktif görüntüleme dilleri</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.analytics.localeBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Henüz dil aktivitesi kaydedilmedi.</p>
                ) : (
                  data.analytics.localeBreakdown.map((row) => (
                    <div key={row.locale} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="uppercase font-medium">{row.locale}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {row.count} (%{row.pct})
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${row.pct}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Conversion Funnels */}
          <div className="grid gap-4 lg:grid-cols-3">
            <FunnelCard
              title="Oda Servisi Hunisi"
              description="Menü → Sepet → Ödeme → Sipariş"
              steps={data.analytics.roomServiceFunnel}
            />
            <FunnelCard
              title="Spa İlgi Hunisi"
              description="Sayfa → Bakım → Rezervasyon → İletişim"
              steps={data.analytics.spaFunnel}
            />
            <FunnelCard
              title="Restoran İlgi Hunisi"
              description="Sayfa → Detay → Rezervasyon → İletişim"
              steps={data.analytics.restaurantFunnel}
            />
          </div>

          {/* AI Assistant Topics + Insight to Action */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bot className="h-4 w-4" />
                  AI Asistan En Sık Misafir Soruları
                </CardTitle>
                <CardDescription>
                  Kural tabanlı konu sınıflandırması (ek AI maliyeti olmadan) — eksik otel bilgilerini doğrudan güncelleyin.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline">{data.analytics.aiUsage.requests} sohbet</Badge>
                <Badge variant="outline">${data.analytics.aiUsage.totalCostUsd.toFixed(4)} maliyet</Badge>
                {data.analytics.aiUsage.avgLatencyMs !== null && (
                  <Badge variant="outline">{data.analytics.aiUsage.avgLatencyMs} ms ort.</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {data.analytics.aiTopics.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Bu dönemde henüz AI sohbet konusu kaydedilmedi.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {data.analytics.aiTopics.map((topic) => (
                    <div
                      key={topic.topic}
                      className="flex items-center justify-between gap-2 rounded-lg border p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {AI_TOPIC_LABELS[topic.topic]?.label ?? topic.label}
                        </p>
                        <p className="text-xs text-muted-foreground">{topic.count} soru</p>
                      </div>
                      <Button asChild size="sm" variant="outline" className="shrink-0">
                        <Link href={topic.href}>
                          {AI_TOPIC_LABELS[topic.topic]?.actionLabel ?? topic.actionLabel}
                          <ArrowRight className="h-3 w-3 ml-1" />
                        </Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Separator />

          {/* Built-in QR Code Generator */}
          <QrGeneratorCard />
        </TabsContent>
      </Tabs>
    </div>
  )
}
