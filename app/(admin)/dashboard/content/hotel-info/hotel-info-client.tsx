"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Phone, Mail, MessageCircle, Wifi, Clock, FileText } from "lucide-react"
import { updateHotelInfo, type HotelInfoData } from "@/lib/actions/hotel-info"

export default function HotelInfoClient({ initialData }: { initialData: HotelInfoData }) {
  const [form, setForm] = useState(initialData)

  function set(key: keyof HotelInfoData) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((p) => ({ ...p, [key]: e.target.value }))
  }

  function handleSave() {
    toast.promise(updateHotelInfo(form), {
      loading: "Kaydediliyor...",
      success: "Otel bilgileri kaydedildi",
      error: "Kaydetme başarısız oldu",
    })
  }

  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl md:grid-cols-2">
      <div className="flex items-center justify-between col-span-full">
        <div>
          <h1 className="text-2xl font-semibold">Otel Bilgileri</h1>
          <p className="text-sm text-muted-foreground mt-1">
            İletişim bilgilerini, Wi-Fi ayarlarını ve otel politikalarını yönetin
          </p>
        </div>
      </div>

      <Card >
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Otel Hakkında
          </CardTitle>
          <CardDescription>Otel bilgileri sayfasında gösterilen karşılama metni (İngilizce temel metin)</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea value={form.aboutText} onChange={set("aboutText")} rows={4} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Phone className="h-4 w-4" />
            İletişim Bilgileri
          </CardTitle>
          <CardDescription>Misafirlere gösterilen iletişim kanalları</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone" className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" /> Telefon
              </Label>
              <Input id="phone" value={form.phone} onChange={set("phone")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp" className="flex items-center gap-1.5">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </Label>
              <Input id="whatsapp" value={form.whatsapp} onChange={set("whatsapp")} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email" className="flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" /> E-posta
            </Label>
            <Input id="email" type="email" value={form.email} onChange={set("email")} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Wifi className="h-4 w-4" />
            Wi-Fi Ayarları
          </CardTitle>
          <CardDescription>Otel bilgileri sayfasında gösterilen misafir ağ bilgileri</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 gap-4 align-items-end">
            <div className="space-y-2">
              <Label htmlFor="wifi-name">Ağ Adı (SSID)</Label>
              <Input id="wifi-name" value={form.wifiName} onChange={set("wifiName")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wifi-pass">Şifre</Label>
              <Input id="wifi-pass" value={form.wifiPassword} onChange={set("wifiPassword")} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-4 w-4" />
            Giriş ve Çıkış Saatleri
          </CardTitle>
          <CardDescription>Misafirlere gösterilen giriş ve çıkış saatleri</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="checkin-start">Giriş Başlangıcı</Label>
              <Input id="checkin-start" type="time" value={form.checkInStart} onChange={set("checkInStart")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="checkin-end">Giriş Bitişi</Label>
              <Input id="checkin-end" type="time" value={form.checkInEnd} onChange={set("checkInEnd")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="checkout">Çıkış Saati</Label>
              <Input id="checkout" type="time" value={form.checkOut} onChange={set("checkOut")} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            İptal Politikası
          </CardTitle>
          <CardDescription>Otel bilgileri sayfasındaki açılır bölümde gösterilen politika metni</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea value={form.cancellationPolicy} onChange={set("cancellationPolicy")} rows={4} />
        </CardContent>
      </Card>

      <div className="flex justify-end col-span-full">
        <Button onClick={handleSave} size="lg">Tüm Değişiklikleri Kaydet</Button>
      </div>
    </div>
  )
}
