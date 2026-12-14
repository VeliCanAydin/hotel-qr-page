"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Pencil, Plus, Trash2, Clock, DollarSign, CalendarCheck } from "lucide-react"
import {
  createSpaService,
  updateSpaService,
  deleteSpaService,
  type SpaServiceInput,
} from "@/lib/actions/spa-services"

type SpaService = SpaServiceInput

const EMPTY: Omit<SpaService, 'id'> = {
  name: '',
  description: '',
  image: '',
  imageAlt: '',
  openTime: null,
  closeTime: null,
  isFree: true,
  price: '',
  requiresReservation: false,
  tags: '',
  orderIndex: 0,
}

export default function SpaClient({ initialServices }: { initialServices: SpaService[] }) {
  const [services, setServices] = useState(initialServices)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<SpaService>({ id: '', ...EMPTY })

  function openCreate() {
    setEditingId(null)
    setForm({ id: crypto.randomUUID(), ...EMPTY, orderIndex: services.length })
    setDialogOpen(true)
  }

  function openEdit(service: SpaService) {
    setEditingId(service.id)
    setForm({
      ...service,
      openTime: service.openTime?.slice(0, 5) ?? null,
      closeTime: service.closeTime?.slice(0, 5) ?? null,
    })
    setDialogOpen(true)
  }

  function setField<K extends keyof SpaService>(key: K, value: SpaService[K]) {
    setForm((p) => ({ ...p, [key]: value }))
  }

  function handleSave() {
    if (!form.name.trim()) return
    if (editingId) {
      const { id, ...data } = form
      setServices((prev) => prev.map((s) => (s.id === id ? form : s)))
      setDialogOpen(false)
      toast.promise(updateSpaService(id, data), {
        loading: 'Kaydediliyor...',
        success: `${form.name} güncellendi`,
        error: 'Kaydetme başarısız oldu',
      })
    } else {
      setServices((prev) => [...prev, form])
      setDialogOpen(false)
      toast.promise(createSpaService(form), {
        loading: 'Oluşturuluyor...',
        success: `${form.name} oluşturuldu`,
        error: 'Oluşturma başarısız oldu',
      })
    }
  }

  function handleDelete(service: SpaService) {
    setServices((prev) => prev.filter((s) => s.id !== service.id))
    toast.promise(deleteSpaService(service.id), {
      loading: 'Siliniyor...',
      success: `${service.name} silindi`,
      error: 'Silme başarısız oldu',
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Spa Hizmetleri</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Spa ve bakım hizmetlerinin detaylarını yönetin
          </p>
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4 mr-1" />
          Hizmet Ekle
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {services.map((service) => (
          <Card key={service.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{service.name}</CardTitle>
                  <CardDescription className="mt-1 text-xs leading-relaxed line-clamp-2">
                    {service.description}
                  </CardDescription>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(service)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => handleDelete(service)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {service.openTime && service.closeTime
                    ? `${service.openTime.slice(0, 5)} – ${service.closeTime.slice(0, 5)}`
                    : service.openTime?.slice(0, 5) || service.closeTime?.slice(0, 5) || '—'}
                </span>
                <span className="flex items-center gap-1">
                  <DollarSign className="h-3.5 w-3.5" />
                  {service.isFree ? 'Ücretsiz' : service.price}
                </span>
                {service.requiresReservation && (
                  <span className="flex items-center gap-1">
                    <CalendarCheck className="h-3.5 w-3.5" />
                    Rezervasyon gerekli
                  </span>
                )}
              </div>
              {service.tags && (
                <div className="flex flex-wrap gap-1">
                  {service.tags.split(',').filter(Boolean).map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-xs">
                      {tag.trim()}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Spa Hizmetini Düzenle' : 'Spa Hizmeti Ekle'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Hizmet Adı</Label>
              <Input value={form.name} onChange={(e) => setField('name', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Açıklama</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Görsel Yolu</Label>
                <Input
                  value={form.image}
                  onChange={(e) => setField('image', e.target.value)}
                  placeholder="/spa/image.jpeg"
                />
              </div>
              <div className="space-y-2">
                <Label>Görsel Alt Metni</Label>
                <Input
                  value={form.imageAlt}
                  onChange={(e) => setField('imageAlt', e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Çalışma Saatleri</Label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={form.openTime ?? ''}
                  onChange={(e) => setField('openTime', e.target.value || null)}
                  className="flex-1 px-3 py-2 text-sm border rounded-md bg-background"
                />
                <span className="text-muted-foreground text-sm shrink-0">–</span>
                <input
                  type="time"
                  value={form.closeTime ?? ''}
                  onChange={(e) => setField('closeTime', e.target.value || null)}
                  className="flex-1 px-3 py-2 text-sm border rounded-md bg-background"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Etiketler (virgülle ayırın)</Label>
              <Input
                value={form.tags}
                onChange={(e) => setField('tags', e.target.value)}
                placeholder="örn. Klasik, Aroma, Rahatlama"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFree}
                  onChange={(e) => setField('isFree', e.target.checked)}
                  className="h-4 w-4 rounded border"
                />
                <span className="text-sm">Ücretsiz</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.requiresReservation}
                  onChange={(e) => setField('requiresReservation', e.target.checked)}
                  className="h-4 w-4 rounded border"
                />
                <span className="text-sm">Rezervasyon Gerekli</span>
              </label>
            </div>
            {!form.isFree && (
              <div className="space-y-2">
                <Label>Fiyat Bilgisi</Label>
                <Input
                  value={form.price}
                  onChange={(e) => setField('price', e.target.value)}
                  placeholder="örn. 60 €'dan itibaren"
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              İptal
            </Button>
            <Button onClick={handleSave} disabled={!form.name.trim()}>
              {editingId ? 'Değişiklikleri Kaydet' : 'Ekle'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
