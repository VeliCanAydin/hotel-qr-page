'use client'

import { BellOff, BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useAdminPush } from '@/hooks/use-admin-push'

const PUSH_ERROR_MESSAGES: Record<string, string> = {
  'Push notifications are not configured (missing VAPID key).':
    'Anlık bildirimler yapılandırılmamış (VAPID anahtarı eksik).',
  'Browser notification permission was not granted.':
    'Tarayıcı bildirim izni verilmedi.',
  'Could not read push subscription keys.':
    'Bildirim abonelik anahtarları okunamadı.',
  'Failed to enable notifications on this device.':
    'Bu cihazda bildirimler açılamadı.',
  'Failed to disable notifications.':
    'Bildirimler kapatılamadı.',
}

function formatPushError(error: string): string {
  return PUSH_ERROR_MESSAGES[error] ?? error
}

export function AdminPushToggle() {
  const { status, isBusy, subscribe, unsubscribe } = useAdminPush()

  if (status === 'unsupported' || status === 'loading') {
    return null
  }

  const isSubscribed = status === 'subscribed'

  async function handleClick() {
    if (isSubscribed) {
      const result = await unsubscribe()
      if ('error' in result) {
        toast.error(formatPushError(result.error))
      } else {
        toast.success('Bu cihazda anlık bildirimler kapatıldı.')
      }
      return
    }

    const result = await subscribe()
    if ('error' in result) {
      toast.error(formatPushError(result.error))
    } else {
      toast.success('Bu cihazda anlık bildirimler açıldı.')
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isBusy}
      onClick={handleClick}
      aria-label={isSubscribed ? 'Yönetici bildirimlerini kapat' : 'Yönetici bildirimlerini aç'}
      title={
        status === 'denied'
          ? 'Tarayıcı ayarlarınızda bildirimler engellenmiş'
          : isSubscribed
            ? 'Bu cihazda anlık bildirimleri kapatmak için tıklayın'
            : 'Bu cihazda anlık bildirimleri açmak için tıklayın'
      }
    >
      {isSubscribed ? (
        <>
          <BellRing className="size-3.5" />
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          <span>Bildirimler Açık</span>
        </>
      ) : (
        <>
          <BellOff className="size-3.5" />
          <span>Bildirimleri Aç</span>
        </>
      )}
    </Button>
  )
}
