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

const hotelTimestampFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Istanbul',
  dateStyle: 'medium',
  timeStyle: 'short',
  hourCycle: 'h23',
})

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${hotelTimestampFormatter.format(date)} (Hotel time)`
}

function formatAge(ageMinutes: number): string {
  if (ageMinutes < 1) return 'just now'
  if (ageMinutes < 60) return `${ageMinutes} min ago`
  const hours = Math.floor(ageMinutes / 60)
  const mins = ageMinutes % 60
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function formatUsd(amount: number): string {
  if (amount <= 0) return '$0.00'
  if (amount < 0.01) return `$${amount.toFixed(4)}`
  return `$${amount.toFixed(2)}`
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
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
    { label: 'Last 7 days', stats: usage.last7d },
    { label: 'Last 30 days', stats: usage.last30d },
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
                <p className="text-[11px] text-muted-foreground">Requests</p>
                <p className="font-semibold tabular-nums">{formatCount(stats.requests)}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Errors</p>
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
                <p className="text-[11px] text-muted-foreground">Spend</p>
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
      label: 'Analytics Rollup',
      ready: env.analyticsEnabled,
      readyText: 'Enabled',
      notReadyText: 'Disabled',
    },
    {
      label: 'AI Weekly Summary',
      ready: env.aiSummaryConfigured,
      readyText: 'Configured',
      notReadyText: 'Missing Key',
    },
    {
      label: 'Web Push VAPID',
      ready: env.vapidConfigured,
      readyText: 'Configured',
      notReadyText: 'Not Configured',
    },
  ]

  const tableItems = [
    { label: 'Reservations', count: tableCounts.reservations },
    { label: 'Room Service Orders', count: tableCounts.roomServiceOrders },
    { label: 'Support Requests', count: tableCounts.guestSupportRequests },
    { label: 'Guest Feedbacks', count: tableCounts.guestFeedbacks },
    { label: 'Analytics Daily Metrics', count: tableCounts.analyticsDailyMetrics },
    { label: 'Guest Push Subs', count: tableCounts.pushSubscriptions },
    { label: 'Admin Push Subs', count: tableCounts.adminPushSubscriptions },
  ]

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4" />
              System Health
            </CardTitle>
            <CardDescription>
              Operational telemetry, cron heartbeat, AI usage, database volume, and runtime readiness.
            </CardDescription>
          </div>
          <Badge variant="outline">Super Admin</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Event Reminders Cron</h3>
              </div>
              {cron.status === 'healthy' ? (
                <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400">
                  Healthy
                </Badge>
              ) : cron.status === 'stale' ? (
                <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 hover:bg-amber-500/15 dark:text-amber-400">
                  Stale
                </Badge>
              ) : (
                <Badge variant="outline">Not recorded yet</Badge>
              )}
            </div>

            {cron.lastRunAt ? (
              <div className="space-y-1 text-sm">
                <p className="font-medium">{formatTimestamp(cron.lastRunAt)}</p>
                <p className="text-xs text-muted-foreground">
                  {cron.ageMinutes !== null ? `Last ran ${formatAge(cron.ageMinutes)}` : null}
                  {cron.ageMinutes !== null && cron.sentCount !== null ? ' · ' : null}
                  {cron.sentCount !== null
                    ? `${formatCount(cron.sentCount)} event reminder${cron.sentCount === 1 ? '' : 's'} dispatched`
                    : null}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No heartbeat recorded in system_meta yet. Waiting for the first scheduled invocation of /api/cron/event-reminders.
              </p>
            )}
          </div>

          <div className="rounded-xl border p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-medium">Environment Readiness</h3>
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
          <h3 className="text-sm font-medium">AI Chat &amp; Calorie Vision Usage</h3>
          <div className="grid gap-4 lg:grid-cols-2">
            <UsagePanel
              title="AI Chat"
              icon={<Bot className="size-4 text-muted-foreground" />}
              usage={usage.aiChat}
            />
            <UsagePanel
              title="Calorie Vision"
              icon={<Camera className="size-4 text-muted-foreground" />}
              usage={usage.calorieVision}
            />
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Database Row Counts</h3>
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
