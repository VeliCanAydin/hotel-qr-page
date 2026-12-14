"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { BellRing, MonitorSmartphone, Send, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { LOCALES, type Locale } from "@/i18n/routing"
import {
  sendCustomNotification,
  type NotificationRecipient,
  type NotificationText,
  type SentNotification,
} from "@/lib/actions/admin-notifications"

const TITLE_MAX = 100
const BODY_MAX = 500

const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  tr: "Türkçe",
  de: "Deutsch",
  ru: "Русский",
}

const DESTINATIONS: { value: string; label: string }[] = [
  { value: "/portal",              label: "Misafir Portalı"  },
  { value: "/portal/requests",     label: "Taleplerim"       },
  { value: "/events",              label: "Etkinlikler"      },
  { value: "/portal/room-service", label: "Oda Servisi"      },
  { value: "/restaurants",         label: "Restoranlar"      },
  { value: "/spa",                 label: "Spa"              },
  { value: "/wellness",            label: "Wellness"         },
  { value: "/hotel-info",          label: "Otel Bilgileri"   },
  { value: "custom",               label: "Özel yol..."      },
]

const EMPTY_TEXTS: Record<Locale, NotificationText> = {
  en: { title: "", body: "" },
  tr: { title: "", body: "" },
  de: { title: "", body: "" },
  ru: { title: "", body: "" },
}

const RECOVERY_TEXTS: Record<Locale, NotificationText> = {
  en: {
    title: "We're here to make it right",
    body: "Thank you for sharing your feedback with us. Our Guest Relations team would love to assist you right away and ensure the rest of your stay is wonderful.",
  },
  tr: {
    title: "Size hemen yardımcı olmak isteriz",
    body: "Geri bildiriminiz için teşekkür ederiz. Misafir İlişkileri ekibimiz konaklamanızın geri kalanını kusursuz kılmak için size hemen destek olmaya hazır.",
  },
  de: {
    title: "Wir möchten es wiedergutmachen",
    body: "Vielen Dank für Ihr Feedback. Unser Guest-Relations-Team hilft Ihnen gerne sofort weiter, damit Ihr restlicher Aufenthalt wunderbar wird.",
  },
  ru: {
    title: "Мы готовы помочь прямо сейчас",
    body: "Благодарим за ваш отзыв. Наша служба по работе с гостями готова немедленно помочь вам и сделать остаток вашего отдыха безупречным.",
  },
}

function formatDateTime(date: Date): string {
  return new Date(date).toLocaleString("tr-TR", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  })
}

export default function NotificationsClient({
  initialRecipients,
  initialHistory,
  initialTarget,
  initialPreset,
}: {
  initialRecipients: NotificationRecipient[]
  initialHistory: SentNotification[]
  initialTarget?: string
  initialPreset?: string
}) {
  const isRecovery = initialPreset === "recovery"
  const resolvedInitialTarget =
    initialTarget && initialRecipients.some((r) => r.reservationCode === initialTarget)
      ? initialTarget
      : "all"

  const [history, setHistory] = useState(initialHistory)
  const [target, setTarget] = useState(resolvedInitialTarget)
  const [destination, setDestination] = useState(isRecovery ? "/portal/requests" : "/portal")
  const [customPath, setCustomPath] = useState("")
  const [texts, setTexts] = useState<Record<Locale, NotificationText>>(
    isRecovery ? RECOVERY_TEXTS : EMPTY_TEXTS
  )
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isSending, setIsSending] = useState(false)

  const recipients = initialRecipients
  const subscribedGuests = useMemo(
    () => recipients.filter((r) => r.deviceCount > 0).length,
    [recipients]
  )
  const totalDevices = useMemo(
    () => recipients.reduce((sum, r) => sum + r.deviceCount, 0),
    [recipients]
  )

  const enComplete = texts.en.title.trim().length > 0 && texts.en.body.trim().length > 0
  const path = destination === "custom" ? customPath : destination
  const canSend = enComplete && path.trim().startsWith("/") && !isSending

  const selectedRecipient = recipients.find((r) => r.reservationCode === target)
  const targetDevices = target === "all" ? totalDevices : (selectedRecipient?.deviceCount ?? 0)

  function setText(locale: Locale, field: keyof NotificationText, value: string) {
    setTexts((prev) => ({ ...prev, [locale]: { ...prev[locale], [field]: value } }))
  }

  async function handleSend() {
    setConfirmOpen(false)
    setIsSending(true)
    const promise = sendCustomNotification({ target, path: path.trim(), texts })
    toast.promise(promise, {
      loading: "Bildirim gönderiliyor...",
      success: (sent) =>
        sent.sentCount > 0
          ? `Bildirim ${sent.sentCount} cihaza iletildi`
          : "Gönderildi — ancak abone cihaz bulunamadığı için kimseye ulaşmadı",
      error: (err) => (err instanceof Error ? err.message : "Bildirim gönderilemedi"),
    })
    try {
      const sent = await promise
      setHistory((prev) => [sent, ...prev].slice(0, 50))
      setTexts(EMPTY_TEXTS)
    } catch {
      // toast.promise already surfaced the error
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Bildirimler</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Konaklayan misafirlere özel anlık bildirimler gönderin — tüm otele veya tek bir odaya
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Konaklayan Misafirler</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{recipients.length}</div>
            <p className="text-xs text-muted-foreground">bugün aktif rezervasyon</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Abone Misafirler</CardTitle>
            <BellRing className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{subscribedGuests}</div>
            <p className="text-xs text-muted-foreground">anlık bildirimleri etkinleştiren</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Erişilebilir Cihazlar</CardTitle>
            <MonitorSmartphone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalDevices}</div>
            <p className="text-xs text-muted-foreground">anlık bildirim için kayıtlı</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bildirim Oluştur</CardTitle>
          <CardDescription>
            İngilizce metin zorunludur ve yedek (fallback) dil olarak kullanılır; diğer diller isteğe
            bağlıdır. Her misafir kendi portal diline uygun metni alır.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label>Alıcı</Label>
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    Tüm konaklayan misafirler ({totalDevices} cihaz)
                  </SelectItem>
                  {recipients.map((r) => (
                    <SelectItem key={r.reservationCode} value={r.reservationCode}>
                      Oda {r.roomNumber} — {r.guestName}
                      {r.deviceCount === 0
                        ? " (cihaz yok)"
                        : ` (${r.deviceCount} cihaz)`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {targetDevices === 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Bu alıcının abone cihazı yok — bildirim kimseye ulaşmayacaktır.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label>Dokunulduğunda Açılacak Sayfa</Label>
              <Select value={destination} onValueChange={setDestination}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DESTINATIONS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {destination === "custom" && (
                <Input
                  placeholder="/portal (dil öneki olmadan yol)"
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                />
              )}
            </div>
          </div>

          <Tabs defaultValue="en">
            <TabsList>
              {LOCALES.map((locale) => (
                <TabsTrigger key={locale} value={locale}>
                  {LOCALE_LABELS[locale]}
                  {locale === "en" ? (
                    <span className="text-destructive ml-0.5">*</span>
                  ) : texts[locale].title.trim() && texts[locale].body.trim() ? (
                    <span className="text-green-600 ml-0.5">●</span>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
            {LOCALES.map((locale) => (
              <TabsContent key={locale} value={locale} className="flex flex-col gap-4 pt-2">
                {locale !== "en" && (
                  <p className="text-xs text-muted-foreground">
                    İsteğe bağlı — boş bırakılırsa {LOCALE_LABELS[locale]} kullanan misafirlere
                    İngilizce metin gönderilir.
                  </p>
                )}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={`title-${locale}`}>Başlık</Label>
                    <span className="text-xs text-muted-foreground">
                      {texts[locale].title.length}/{TITLE_MAX}
                    </span>
                  </div>
                  <Input
                    id={`title-${locale}`}
                    maxLength={TITLE_MAX}
                    placeholder={locale === "en" ? "Örn: Pool party tonight!" : ""}
                    value={texts[locale].title}
                    onChange={(e) => setText(locale, "title", e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={`body-${locale}`}>Mesaj</Label>
                    <span className="text-xs text-muted-foreground">
                      {texts[locale].body.length}/{BODY_MAX}
                    </span>
                  </div>
                  <Textarea
                    id={`body-${locale}`}
                    rows={3}
                    maxLength={BODY_MAX}
                    placeholder={
                      locale === "en"
                        ? "Örn: Join us at the main pool at 21:00 for live music and cocktails."
                        : ""
                    }
                    value={texts[locale].body}
                    onChange={(e) => setText(locale, "body", e.target.value)}
                  />
                </div>
              </TabsContent>
            ))}
          </Tabs>

          <div className="flex justify-end">
            <Button
              disabled={!canSend}
              onClick={() => (target === "all" ? setConfirmOpen(true) : handleSend())}
            >
              <Send className="h-4 w-4 mr-1" />
              {target === "all" ? "Tüm Misafirlere Gönder" : "Bildirim Gönder"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Gönderilen Bildirimler</CardTitle>
          <CardDescription>Personel tarafından gönderilen son 50 bildirim</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Henüz bildirim gönderilmedi.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gönderim</TableHead>
                  <TableHead>Bildirim</TableHead>
                  <TableHead>Alıcı</TableHead>
                  <TableHead className="text-right">Cihaz</TableHead>
                  <TableHead>Gönderen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(n.createdAt)}
                    </TableCell>
                    <TableCell className="max-w-md">
                      <div className="font-medium">{n.title}</div>
                      <div className="text-sm text-muted-foreground truncate">{n.body}</div>
                    </TableCell>
                    <TableCell>
                      {n.target === "all" ? (
                        <Badge variant="secondary">Tüm misafirler</Badge>
                      ) : (
                        <span className="text-sm">{n.targetLabel}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{n.sentCount}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{n.sentBy}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tüm konaklayan misafirlere gönderilsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{texts.en.title}&rdquo; bildirimi {subscribedGuests} misafire ait {totalDevices} cihaza
              gönderilecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleSend}>Şimdi Gönder</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
