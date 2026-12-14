'use client'

import { BellOff, BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useAdminPush } from '@/hooks/use-admin-push'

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
        toast.error(result.error)
      } else {
        toast.success('Push alerts disabled on this device.')
      }
      return
    }

    const result = await subscribe()
    if ('error' in result) {
      toast.error(result.error)
    } else {
      toast.success('Push alerts enabled on this device.')
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isBusy}
      onClick={handleClick}
      aria-label={isSubscribed ? 'Disable admin push alerts' : 'Enable admin push alerts'}
      title={
        status === 'denied'
          ? 'Notifications are blocked in your browser settings'
          : isSubscribed
            ? 'Click to disable push alerts on this device'
            : 'Click to enable push alerts on this device'
      }
    >
      {isSubscribed ? (
        <>
          <BellRing className="size-3.5" />
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          <span>Alerts On</span>
        </>
      ) : (
        <>
          <BellOff className="size-3.5" />
          <span>Enable Alerts</span>
        </>
      )}
    </Button>
  )
}
