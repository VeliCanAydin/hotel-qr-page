import { getTranslations, setRequestLocale } from 'next-intl/server'
import { MessageSquareText, Plus } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { requireGuestReservation } from '@/lib/guest-session'
import { getGuestSupportRequests } from '@/lib/queries/portal'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'

const STATUS_BADGE_CLASSES: Record<string, string> = {
  open: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
  'in-progress': 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-300',
  resolved: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
}

const STATUS_LABEL_KEYS: Record<string, 'requestStatus.open' | 'requestStatus.inProgress' | 'requestStatus.resolved'> = {
  open: 'requestStatus.open',
  'in-progress': 'requestStatus.inProgress',
  resolved: 'requestStatus.resolved',
}

export default async function GuestRequestsPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('portal')
  const tFb = await getTranslations('fb')
  const reservation = await requireGuestReservation(locale)

  const requests = await getGuestSupportRequests(reservation.reservationCode)

  if (requests.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="rounded-full bg-muted p-4">
            <MessageSquareText className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">{t('noRequests')}</p>
            <p className="text-sm text-muted-foreground max-w-60">
              {t('noRequestsDesc')}
            </p>
          </div>
          <Button asChild size="sm">
            <Link href="/feedback">
              <Plus className="h-4 w-4" />
              {t('newRequest')}
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button asChild variant="outline" size="sm">
          <Link href="/feedback">
            <Plus className="h-4 w-4" />
            {t('newRequest')}
          </Link>
        </Button>
      </div>

      {requests.map((req) => {
        const statusKey = STATUS_LABEL_KEYS[req.status]
        const statusLabel = statusKey ? t(statusKey) : req.status
        const typeLabel =
          req.requestType === 'complaint' ? tFb('complaint') : tFb('supportRequest')
        const categoryLabel = tFb.has(`issueCategories.${req.issueCategory}`)
          ? tFb(`issueCategories.${req.issueCategory}`)
          : req.issueCategory
        const responseText = req.staffResponse.trim()

        return (
          <Card key={req.id}>
            <CardHeader className="px-4 pt-4 pb-2 gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold leading-snug">{req.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(new Date(req.createdAt), locale)}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={cn('shrink-0', STATUS_BADGE_CLASSES[req.status])}
                >
                  {statusLabel}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="text-[11px]">
                  {typeLabel}
                </Badge>
                <Badge variant="outline" className="text-[11px] font-normal">
                  {categoryLabel}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="px-4 pb-4 space-y-3">
              <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words">
                {req.message}
              </p>

              {responseText && (
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      {t('hotelResponse')}
                    </span>
                    {req.staffResponseAt && (
                      <span className="text-[11px] text-muted-foreground">
                        {formatDateTime(new Date(req.staffResponseAt), locale)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm whitespace-pre-wrap break-words">
                    {responseText}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
