import { getTranslations, setRequestLocale } from 'next-intl/server'
import { requireGuestReservation } from '@/lib/guest-session'
import { getGuestRoomServiceOrders } from '@/lib/queries/portal'
import { Card, CardContent } from '@/components/ui/card'
import { UtensilsCrossed } from 'lucide-react'
import GuestOrderCard from './order-card'

export default async function GuestRoomServicePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('portal')
  const reservation = await requireGuestReservation(locale)

  const orders = await getGuestRoomServiceOrders(reservation.reservationCode)

  if (orders.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="rounded-full bg-muted p-4">
            <UtensilsCrossed className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">{t('noOrders')}</p>
            <p className="text-sm text-muted-foreground max-w-55">
              {t('noOrdersDesc')}
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <GuestOrderCard key={order.id} order={order} />
      ))}
    </div>
  )
}
