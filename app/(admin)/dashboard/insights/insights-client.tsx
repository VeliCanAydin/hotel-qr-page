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
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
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
        staffActionNote: note.trim() || 'Followed up with in-house guest',
      })
      if (!updated) throw new Error('Feedback not found')
      toast.success(`Room ${item.roomNumber} marked followed up`)
      onResolved(item.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save follow-up')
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
              Room {item.roomNumber} · {item.guestName}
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
                ? 'Checking out today'
                : item.nightsLeft === 1
                  ? 'Checking out tomorrow'
                  : `${item.nightsLeft} nights left`}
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
                Recovery Push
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
              {noteOpen ? 'Cancel' : 'Follow Up'}
            </Button>
          )}
        </div>
      </div>

      {noteOpen && (
        <div className="space-y-2 border-t pt-3">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What action did Guest Relations take? (e.g., called room, sent fruit basket, resolved AC issue)"
            rows={2}
            disabled={saving}
          />
          <div className="flex justify-end">
            <Button type="button" size="sm" onClick={handleResolve} disabled={saving}>
              {saving ? 'Saving…' : 'Mark Followed Up'}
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
              <span className="font-medium">{step.label}</span>
              <span className="tabular-nums text-muted-foreground">
                {step.count} · {step.conversionPct}%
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
      ? `\n\nAI Comment Themes (${aiSummary.weekKey}):\n${aiSummary.executiveBrief}\n• Top Praise: ${aiSummary.topPraise.join(' | ')}\n• Top Complaints: ${aiSummary.topComplaints.join(' | ')}\n• Next Actions: ${aiSummary.recommendedActions.join(' | ')}`
      : ''
    try {
      await navigator.clipboard.writeText(`${data.ruleBasedSummaryText}${aiBlock}`)
      toast.success('Executive summary copied to clipboard')
    } catch {
      toast.error('Could not copy summary')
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
      toast.success('Weekly AI comment summary updated')
    } catch {
      toast.error('Failed to generate AI summary')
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
          <h1 className="text-2xl font-semibold">Operational Insights</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Actionable recovery alerts, SLA &amp; revenue summary, and QR engagement — zero external SaaS.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 p-1 self-start">
          <Button
            type="button"
            size="sm"
            variant={data.rangeDays === 7 ? 'default' : 'ghost'}
            onClick={() => switchRange(7)}
          >
            Last 7 days
          </Button>
          <Button
            type="button"
            size="sm"
            variant={data.rangeDays === 30 ? 'default' : 'ghost'}
            onClick={() => switchRange(30)}
          >
            Last 30 days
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
            Action Radar
            {radarCount > 0 && (
              <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                {radarCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="operations" className="gap-2">
            <TrendingUp className="h-4 w-4" />
            Operations
          </TabsTrigger>
          <TabsTrigger value="qr" className="gap-2">
            <QrCode className="h-4 w-4" />
            QR &amp; Funnels
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ACTION RADAR */}
        <TabsContent value="radar" className="space-y-6">
          {radarCount === 0 && data.radar.roomHotspots.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <p className="font-medium">All clear — no urgent items right now</p>
                <p className="text-sm text-muted-foreground max-w-md">
                  No unhappy in-house guests, overdue orders/tickets, or recurring room issues were detected.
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
                        In-House Service Recovery
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Guests currently staying who left a low rating or open complaint — sorted by soonest checkout.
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
                                {comp.roomNumber ? `Room ${comp.roomNumber} · ` : ''}
                                {comp.guestName}
                              </span>
                              <Badge variant="destructive">Complaint</Badge>
                              <Badge variant="outline">{comp.issueCategory}</Badge>
                              {comp.nightsLeft !== null && (
                                <Badge variant="secondary">
                                  {comp.nightsLeft <= 1
                                    ? 'Checking out soon'
                                    : `${comp.nightsLeft} nights left`}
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
                                  Recovery Push
                                </Link>
                              </Button>
                            )}
                            <Button asChild size="sm">
                              <Link href="/dashboard/guests/support-requests">
                                Open Ticket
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
                    SLA Waiting Alerts
                  </h2>
                  <div className="grid gap-3 md:grid-cols-2">
                    {data.radar.slaAlerts.map((alert) => (
                      <Link key={`${alert.kind}-${alert.id}`} href={alert.href}>
                        <Card className="hover:bg-accent/40 transition-colors">
                          <CardContent className="flex items-center justify-between p-4">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline">Room {alert.roomNumber}</Badge>
                                <span className="text-sm font-medium">{alert.label}</span>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {alert.kind === 'order'
                                  ? 'Pending room service order (>30m)'
                                  : 'Unanswered support request (>2h)'}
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
                      Maintenance &amp; Issue Hotspots (Last 14 days)
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Rooms or floors with 2+ support requests — ideal for preventive maintenance checks.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.radar.roomHotspots.map((spot) => (
                      <Card key={spot.roomNumber}>
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">
                              Room {spot.roomNumber}
                              {spot.floor !== null ? ` · Floor ${spot.floor}` : ''}
                            </span>
                            <Badge variant="destructive">{spot.count} tickets</Badge>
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
                              Inspect Support Log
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
                  Executive Briefing ({data.weekKey})
                </CardTitle>
                <CardDescription>
                  Instant rule-based numbers + optional on-demand AI summary of written comments (cached weekly).
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={handleCopyExecutiveSummary}>
                  <Copy className="h-3.5 w-3.5 mr-1.5" />
                  Copy Summary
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
                  {aiSummary ? 'Refresh AI Summary' : 'Generate AI Summary'}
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
                      AI Comment Synthesis ({aiSummary.reviewCount} reviews/complaints)
                    </span>
                    <span>
                      Cached · {aiSummary.provider} ·{' '}
                      {new Date(aiSummary.generatedAt).toLocaleString('en-GB', {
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
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">Top Praise</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {aiSummary.topPraise.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-destructive">Top Complaints</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {aiSummary.topComplaints.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-primary">Recommended Actions</p>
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
                  Tip: Set <code className="font-mono">GEMINI_API_KEY</code> or{' '}
                  <code className="font-mono">OPENAI_API_KEY</code> in <code className="font-mono">.env.local</code> to enable one-click multilingual comment summarization.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* Room Service Operations */}
          {data.orders && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">Room Service Performance</CardTitle>
                  <CardDescription>Revenue, SLA turnaround, peak hours &amp; top items</CardDescription>
                </div>
                {canManageRoomService && (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/services/room-service">
                      Manage Menu
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Revenue</span>
                      <DeltaBadge delta={data.orders.revenueDeltaPct} />
                    </div>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      ${data.orders.revenue.toFixed(2)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {data.orders.count} orders · AOV ${data.orders.avgOrderValue.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <span className="text-xs text-muted-foreground">Avg Confirm Time</span>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {formatSla(data.orders.prepSla.avgMinutes)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Median {formatSla(data.orders.prepSla.medianMinutes)} ({data.orders.prepSla.count} tracked)
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <span className="text-xs text-muted-foreground">Avg Delivery SLA</span>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {formatSla(data.orders.deliverySla.avgMinutes)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Median {formatSla(data.orders.deliverySla.medianMinutes)} ({data.orders.deliverySla.count} tracked)
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <span className="text-xs text-muted-foreground">Cancellations</span>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {data.orders.cancelledCount}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {data.orders.cancellationRatePct}% of all orders
                    </p>
                  </div>
                </div>

                {/* Hourly Demand Bar Chart */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Orders by Hour (Hotel Time)
                  </p>
                  <div className="grid grid-cols-12 sm:grid-cols-24 gap-1 items-end h-24 pt-2">
                    {data.orders.hourly.map((bucket) => (
                      <div
                        key={bucket.hour}
                        className="flex flex-col items-center gap-1 h-full justify-end"
                        title={`${bucket.label}: ${bucket.count} orders`}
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
                      Top Ordered Items
                    </p>
                    {data.orders.topItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No orders in this window.</p>
                    ) : (
                      <div className="space-y-2">
                        {data.orders.topItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                          >
                            <span className="font-medium truncate">{item.name}</span>
                            <span className="text-xs text-muted-foreground tabular-nums shrink-0 ml-2">
                              {item.quantity}x · ${item.revenue.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Cancellation Reasons
                    </p>
                    {data.orders.cancellationReasons.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No cancellations in this window.</p>
                    ) : (
                      <div className="space-y-2">
                        {data.orders.cancellationReasons.map((r, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                          >
                            <span className="truncate">{r.reason}</span>
                            <Badge variant="outline" className="shrink-0 ml-2">
                              {r.cancelledBy} · {r.count}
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
                  <CardTitle className="text-base">Support &amp; Housekeeping SLA</CardTitle>
                  <CardDescription>
                    {data.support.count} tickets · {data.support.resolvedCount} resolved
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">Avg First Response</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {formatSla(data.support.firstResponseSla.avgMinutes)}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">Avg Resolution</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {formatSla(data.support.resolutionSla.avgMinutes)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      By Category
                    </p>
                    {data.support.categories.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No requests in this window.</p>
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
                  <CardTitle className="text-base">Guest Satisfaction &amp; NPS</CardTitle>
                  <CardDescription>
                    {data.satisfaction.count} reviews in last {data.rangeDays} days
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">Average Rating</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {data.satisfaction.avgRating !== null
                          ? `${data.satisfaction.avgRating.toFixed(1)}/5`
                          : '—'}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground">NPS Score</span>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {data.satisfaction.nps.nps !== null
                          ? `${data.satisfaction.nps.nps > 0 ? '+' : ''}${data.satisfaction.nps.nps}`
                          : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Category Averages
                    </p>
                    {data.satisfaction.categoryAverages.map((cat) => (
                      <div key={cat.key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{cat.label}</span>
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
                        <Badge key={tt.tripType} variant="secondary" className="capitalize">
                          {tt.tripType}: {tt.avgRating}/5 ({tt.count})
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
                <CardTitle className="text-base">Top QR Placements</CardTitle>
                <CardDescription>Scans tagged via ?src=...</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.analytics.qrScans.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No tagged QR scans yet. Generate and print a QR code below to start tracking placements.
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
                <CardTitle className="text-base">Most Visited Modules</CardTitle>
                <CardDescription>Session-deduplicated guest views</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.analytics.moduleViews.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No module views recorded in this window.</p>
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
                <CardTitle className="text-base">Guest Language Mix</CardTitle>
                <CardDescription>Active browsing languages</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.analytics.localeBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No language activity recorded yet.</p>
                ) : (
                  data.analytics.localeBreakdown.map((row) => (
                    <div key={row.locale} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="uppercase font-medium">{row.locale}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {row.count} ({row.pct}%)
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
              title="Room Service Funnel"
              description="Menu → Cart → Checkout → Placed Order"
              steps={data.analytics.roomServiceFunnel}
            />
            <FunnelCard
              title="Spa Interest Funnel"
              description="Page → Treatment → Reserve Drawer → Contact"
              steps={data.analytics.spaFunnel}
            />
            <FunnelCard
              title="Restaurant Interest Funnel"
              description="Page → Details → Reserve Drawer → Contact"
              steps={data.analytics.restaurantFunnel}
            />
          </div>

          {/* AI Assistant Topics + Insight to Action */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bot className="h-4 w-4" />
                  AI Assistant Top Guest Questions
                </CardTitle>
                <CardDescription>
                  Rule-based topic classification (zero extra AI cost) — jump straight to update unclear hotel info.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline">{data.analytics.aiUsage.requests} chats</Badge>
                <Badge variant="outline">${data.analytics.aiUsage.totalCostUsd.toFixed(4)} cost</Badge>
                {data.analytics.aiUsage.avgLatencyMs !== null && (
                  <Badge variant="outline">{data.analytics.aiUsage.avgLatencyMs}ms avg</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {data.analytics.aiTopics.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No AI chat topics logged in this window yet.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {data.analytics.aiTopics.map((topic) => (
                    <div
                      key={topic.topic}
                      className="flex items-center justify-between gap-2 rounded-lg border p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{topic.label}</p>
                        <p className="text-xs text-muted-foreground">{topic.count} questions</p>
                      </div>
                      <Button asChild size="sm" variant="outline" className="shrink-0">
                        <Link href={topic.href}>
                          {topic.actionLabel}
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
