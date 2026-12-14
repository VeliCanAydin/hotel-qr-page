import {
  Activity,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  Database,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import type {
  ServiceUsageSummary,
  SystemHealthSnapshot,
} from '@/lib/queries/system-health'

type SystemHealthCardProps = {
  snapshot: SystemHealthSnapshot
}

const hotelTimestampFormatter = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  dateStyle: 'medium',
  timeStyle: 'short',
  hourCycle: 'h23',
})

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${hotelTimestampFormatter.format(date)} (Otel saati)`
}

function formatAge(ageMinutes: number): string {
  if (ageMinutes < 1) return 'az önce'
  if (ageMinutes < 60) return `${ageMinutes} dk önce`
  const hours = Math.floor(ageMinutes / 60)
  const mins = ageMinutes % 60
  if (hours < 24) return mins > 0 ? `${hours} sa ${mins} dk önce` : `${hours} sa önce`
  const days = Math.floor(hours / 24)
  return `${days} gün önce`
}

function formatUsd(amount: number): string {
  if (amount <= 0) return '$0.00'
  if (amount < 0.01) return `$${amount.toFixed(4)}`
  return `$${amount.toFixed(2)}`
}

function formatCount(value: number): string {
  return value.toLocaleString('tr-TR')
}

function UsagePanel({
  title,
  icon,
  usage,
}: {
  title: string
  icon: React.ReactNode
  usage: ServiceUsageSummary
}) {
  const rows = [
    { label: 'Son 7 gün', stats: usage.last7d },
    { label: 'Son 30 gün', stats: usage.last30d },
  ]

  return (
    <div className="rounded-xl border p-4 space-y-3">
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="text-sm font-medium">{title}</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map(({ label, stats }) => (
          <div key={label} className="rounded-lg bg-muted/40 p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-[11px] text-muted-foreground">İstek</p>
                <p className="font-semibold tabular-nums">{formatCount(stats.requests)}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Hata</p>
                <p
                  className={
                    stats.errors > 0
                      ? 'font-semibold tabular-nums text-amber-600 dark:text-amber-400'
                      : 'font-semibold tabular-nums'
                  }
                >
                  {formatCount(stats.errors)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Maliyet</p>
                <p className="font-semibold tabular-nums">{formatUsd(stats.costUsd)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function SystemHealthCard({ snapshot }: SystemHealthCardProps) {
  const { cron, usage, tableCounts, env } = snapshot

  const envItems = [
    {
      label: 'Analitik Özeti',
      ready: env.analyticsEnabled,
      readyText: 'Aktif',
      notReadyText: 'Devre Dışı',
    },
    {
      label: 'Haftalık Yapay Zeka Özeti',
      ready: env.aiSummaryConfigured,
      readyText: 'Yapılandırıldı',
      notReadyText: 'Anahtar Eksik',
    },
    {
      label: 'Web Push VAPID',
      ready: env.vapidConfigured,
      readyText: 'Yapılandırıldı',
      notReadyText: 'Yapılandırılmadı',
    },
  ]

  const tableItems = [
    { label: 'Rezervasyonlar', count: tableCounts.reservations },
    { label: 'Oda Servisi Siparişleri', count: tableCounts.roomServiceOrders },
    { label: 'Destek Talepleri', count: tableCounts.guestSupportRequests },
    { label: 'Misafir Geri Bildirimleri', count: tableCounts.guestFeedbacks },
    { label: 'Günlük Analitik Metrikleri', count: tableCounts.analyticsDailyMetrics },
    { label: 'Misafir Bildirim Abonelikleri', count: tableCounts.pushSubscriptions },
    { label: 'Yönetici Bildirim Abonelikleri', count: tableCounts.adminPushSubscriptions },
  ]

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4" />
              Sistem Sağlığı
            </CardTitle>
            <CardDescription>
              Operasyonel telemetri, zamanlanmış görev durumu, yapay zeka kullanımı, veritabanı hacmi ve çalışma ortamı hazırlığı.
            </CardDescription>
          </div>
          <Badge variant="outline">Süper Yönetici</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Etkinlik Hatırlatma Görevi</h3>
              </div>
              {cron.status === 'healthy' ? (
                <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400">
                  Sağlıklı
                </Badge>
              ) : cron.status === 'stale' ? (
                <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 hover:bg-amber-500/15 dark:text-amber-400">
                  Gecikmiş
                </Badge>
              ) : (
                <Badge variant="outline">Henüz kayıt yok</Badge>
              )}
            </div>

            {cron.lastRunAt ? (
              <div className="space-y-1 text-sm">
                <p className="font-medium">{formatTimestamp(cron.lastRunAt)}</p>
                <p className="text-xs text-muted-foreground">
                  {cron.ageMinutes !== null ? `Son çalışma: ${formatAge(cron.ageMinutes)}` : null}
                  {cron.ageMinutes !== null && cron.sentCount !== null ? ' · ' : null}
                  {cron.sentCount !== null
                    ? `${formatCount(cron.sentCount)} etkinlik hatırlatması gönderildi`
                    : null}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Henüz system_meta tablosunda çalışma kaydı yok. /api/cron/event-reminders görevinin ilk zamanlanmış tetiklenmesi bekleniyor.
              </p>
            )}
          </div>

          <div className="rounded-xl border p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-medium">Ortam Hazırlığı</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {envItems.map((item) => (
                <Badge
                  key={item.label}
                  variant={item.ready ? 'secondary' : 'outline'}
                  className={
                    item.ready
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                  }
                >
                  {item.ready ? (
                    <CheckCircle2 className="size-3" />
                  ) : (
                    <XCircle className="size-3" />
                  )}
                  <span>
                    {item.label}: {item.ready ? item.readyText : item.notReadyText}
                  </span>
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <h3 className="text-sm font-medium">Yapay Zeka Sohbet ve Kalori Analizi Kullanımı</h3>
          <div className="grid gap-4 lg:grid-cols-2">
            <UsagePanel
              title="Yapay Zeka Sohbet"
              icon={<Bot className="size-4 text-muted-foreground" />}
              usage={usage.aiChat}
            />
            <UsagePanel
              title="Kalori Analizi"
              icon={<Camera className="size-4 text-muted-foreground" />}
              usage={usage.calorieVision}
            />
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Veritabanı Kayıt Sayıları</h3>
          </div>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
            {tableItems.map((item) => (
              <div key={item.label} className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground truncate" title={item.label}>
                  {item.label}
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {formatCount(item.count)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
