'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  subscribeAdminPush,
  unsubscribeAdminPush,
} from '@/lib/actions/admin-push-subscriptions'

export type AdminPushStatus =
  | 'loading'
  | 'unsupported'
  | 'idle'
  | 'subscribed'
  | 'denied'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  return Uint8Array.from(rawData, (char) => char.charCodeAt(0))
}

export function useAdminPush() {
  const [status, setStatus] = useState<AdminPushStatus>('loading')
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function detect() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        setStatus('unsupported')
        return
      }
      if (Notification.permission === 'denied') {
        setStatus('denied')
        return
      }
      const registration = await navigator.serviceWorker.getRegistration('/sw.js')
      const subscription = await registration?.pushManager.getSubscription()
      if (!cancelled) setStatus(subscription ? 'subscribed' : 'idle')
    }

    detect().catch(() => {
      if (!cancelled) setStatus('unsupported')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const subscribe = useCallback(async (): Promise<{ ok: true } | { error: string }> => {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    if (!vapidKey) return { error: 'Push notifications are not configured (missing VAPID key).' }

    setIsBusy(true)
    try {
      const registration = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready

      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setStatus(permission === 'denied' ? 'denied' : 'idle')
        return { error: 'Browser notification permission was not granted.' }
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      })

      const json = subscription.toJSON()
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        return { error: 'Could not read push subscription keys.' }
      }

      const result = await subscribeAdminPush({
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      })
      if ('error' in result) {
        await subscription.unsubscribe().catch(() => {})
        return result
      }

      setStatus('subscribed')
      return { ok: true }
    } catch {
      return { error: 'Failed to enable notifications on this device.' }
    } finally {
      setIsBusy(false)
    }
  }, [])

  const unsubscribe = useCallback(async (): Promise<{ ok: true } | { error: string }> => {
    setIsBusy(true)
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js')
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription) {
        await unsubscribeAdminPush(subscription.endpoint)
        await subscription.unsubscribe()
      }
      setStatus('idle')
      return { ok: true }
    } catch {
      return { error: 'Failed to disable notifications.' }
    } finally {
      setIsBusy(false)
    }
  }, [])

  return { status, isBusy, subscribe, unsubscribe }
}
