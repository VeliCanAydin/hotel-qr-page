import { setRequestLocale } from 'next-intl/server'
import { requireGuestReservation } from '@/lib/guest-session'
import { GuestFeedbackForm } from '@/components/guest/guest-feedback-form'

export default async function GuestFeedbackPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const reservation = await requireGuestReservation(locale)

  return (
    <GuestFeedbackForm
      guestName={reservation.guestName}
      roomNumber={reservation.roomNumber}
      stayFrom={reservation.checkIn}
      stayTo={reservation.checkOut}
    />
  )
}
