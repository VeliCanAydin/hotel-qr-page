"use client"

import { useState, useMemo } from "react"
import { toast } from "sonner"
import { FileText, LogIn, LogOut, Pencil, Plus, Search, Trash2 } from "lucide-react"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import {
  createReservation,
  updateReservation,
  updateReservationStatus,
  deleteReservation,
  getOpenRoomServiceOrderCount,
  type Reservation,
  type ReservationInput,
  type ReservationStatus,
} from "@/lib/actions/reservations"

type StatusFilter = "all" | "confirmed" | "checked-in" | "checked-out"

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all",         label: "Tümü"        },
  { value: "confirmed",   label: "Onaylandı"   },
  { value: "checked-in",  label: "Giriş Yaptı" },
  { value: "checked-out", label: "Çıkış Yaptı" },
]

const STATUS_LABEL: Record<string, string> = {
  confirmed:    "Onaylandı",
  "checked-in": "Giriş Yaptı",
  "checked-out":"Çıkış Yaptı",
}

const STATUS_STYLE: Record<string, string> = {
  confirmed:    "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  "checked-in": "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300 border-green-200 dark:border-green-800",
  "checked-out":"bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700",
}

const ROOM_TYPES = [
  { value: "standard", label: "Standart" },
  { value: "deluxe",   label: "Deluxe"   },
  { value: "suite",    label: "Süit"     },
  { value: "villa",    label: "Villa"    },
]

const ROOM_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  ROOM_TYPES.map((t) => [t.value, t.label])
)

const BOARD_TYPES = [
  { value: "room-only",     label: "Sadece Oda"     },
  { value: "bed-breakfast", label: "Oda Kahvaltı"   },
  { value: "half-board",    label: "Yarım Pansiyon" },
  { value: "full-board",    label: "Tam Pansiyon"   },
  { value: "all-inclusive", label: "Her Şey Dahil"  },
]

const BOARD_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  BOARD_TYPES.map((t) => [t.value, t.label])
)

const EMPTY_FORM: ReservationInput = {
  roomNumber: "",
  surname: "",
  guestName: "",
  roomType: "standard",
  boardType: "all-inclusive",
  checkIn: "",
  checkOut: "",
  adults: 2,
  children: 0,
  floor: 1,
  view: "",
  bedType: "",
  email: "",
  phone: "",
  notes: "",
}

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-")
  return `${d}.${m}.${y}`
}

export default function GuestsListClient({
  initialReservations,
}: {
  initialReservations: Reservation[]
}) {
  const [reservationList, setReservationList] = useState(initialReservations)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [detailGuest, setDetailGuest] = useState<Reservation | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<ReservationInput>(EMPTY_FORM)
  const [deleteTarget, setDeleteTarget] = useState<Reservation | null>(null)
  const [checkoutWarning, setCheckoutWarning] = useState<{
    reservation: Reservation
    openOrders: number
  } | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: reservationList.length }
    reservationList.forEach((r) => {
      c[r.status] = (c[r.status] || 0) + 1
    })
    return c
  }, [reservationList])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return reservationList.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false
      if (!q) return true
      return (
        r.guestName.toLowerCase().includes(q) ||
        r.roomNumber.toLowerCase().includes(q) ||
        r.reservationCode.toLowerCase().includes(q)
      )
    })
  }, [reservationList, search, statusFilter])

  function setField<K extends keyof ReservationInput>(key: K, value: ReservationInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  function openEdit(reservation: Reservation) {
    setEditingId(reservation.id)
    setForm({
      roomNumber: reservation.roomNumber,
      surname: reservation.surname,
      guestName: reservation.guestName,
      roomType: reservation.roomType,
      boardType: reservation.boardType,
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      adults: reservation.adults,
      children: reservation.children,
      floor: reservation.floor,
      view: reservation.view,
      bedType: reservation.bedType,
      email: reservation.email,
      phone: reservation.phone,
      notes: reservation.notes,
    })
    setDetailGuest(null)
    setFormOpen(true)
  }

  async function handleSave() {
    if (!form.guestName.trim() || !form.surname.trim() || !form.roomNumber.trim()) {
      toast.error("Misafir adı, soyadı ve oda numarası zorunludur")
      return
    }
    if (!form.checkIn || !form.checkOut) {
      toast.error("Giriş ve çıkış tarihleri zorunludur")
      return
    }
    if (form.checkOut <= form.checkIn) {
      toast.error("Çıkış tarihi giriş tarihinden sonra olmalıdır")
      return
    }

    setIsSaving(true)
    const promise = editingId
      ? updateReservation(editingId, form)
      : createReservation(form)

    toast.promise(promise, {
      loading: "Kaydediliyor...",
      success: editingId ? "Rezervasyon güncellendi" : "Rezervasyon oluşturuldu",
      error: (err) => (err instanceof Error ? err.message : "Kaydedilemedi"),
    })

    try {
      const saved = await promise
      setReservationList((prev) =>
        editingId
          ? prev.map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...prev]
      )
      setFormOpen(false)
    } catch {
      // toast.promise already surfaced the error
    } finally {
      setIsSaving(false)
    }
  }

  async function handleStatusChange(reservation: Reservation, status: ReservationStatus) {
    const promise = updateReservationStatus(reservation.id, status)
    toast.promise(promise, {
      loading: "Güncelleniyor...",
      success: `Oda ${reservation.roomNumber} — ${STATUS_LABEL[status]}`,
      error: "Durum güncellenemedi",
    })
    try {
      const updated = await promise
      setReservationList((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      setDetailGuest((current) => (current?.id === updated.id ? updated : current))
    } catch {
      // toast.promise already surfaced the error
    }
  }

  async function handleCheckOut(reservation: Reservation) {
    let openOrders = 0
    try {
      openOrders = await getOpenRoomServiceOrderCount(reservation.reservationCode)
    } catch {
      // The count is advisory — fall through to a plain check-out if it fails.
    }
    if (openOrders > 0) {
      setCheckoutWarning({ reservation, openOrders })
      return
    }
    await handleStatusChange(reservation, "checked-out")
  }

  async function handleDelete() {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    setDetailGuest(null)
    setReservationList((prev) => prev.filter((r) => r.id !== target.id))
    toast.promise(deleteReservation(target.id), {
      loading: "Siliniyor...",
      success: `${target.reservationCode} numaralı rezervasyon silindi`,
      error: "Silinemedi",
    })
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Misafir Listesi</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tüm rezervasyonlar — mevcut ve yaklaşan konaklamalar
          </p>
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4 mr-1" />
          Rezervasyon Ekle
        </Button>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <Button
              key={f.value}
              variant={statusFilter === f.value ? "default" : "outline"}
              size="sm"
              onClick={() => setStatusFilter(f.value)}
            >
              {f.label}
              <span className="ml-1.5 text-xs opacity-70">{counts[f.value] ?? 0}</span>
            </Button>
          ))}
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Misafir, oda numarası, rezervasyon kodu…"
            className="pl-8 w-full sm:w-64"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Oda</TableHead>
              <TableHead>Misafir</TableHead>
              <TableHead>Durum</TableHead>
              <TableHead>Giriş</TableHead>
              <TableHead>Çıkış</TableHead>
              <TableHead className="hidden md:table-cell">Kod</TableHead>
              <TableHead className="hidden md:table-cell">Oda / Pansiyon</TableHead>
              <TableHead className="hidden md:table-cell">Kişi</TableHead>
              <TableHead className="w-24 text-center">İşlemler</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                  Misafir bulunamadı.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.roomNumber}</TableCell>
                  <TableCell>{r.guestName}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn(STATUS_STYLE[r.status] ?? "bg-muted text-muted-foreground")}
                    >
                      {STATUS_LABEL[r.status] ?? r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm tabular-nums">{formatDate(r.checkIn)}</TableCell>
                  <TableCell className="text-sm tabular-nums">{formatDate(r.checkOut)}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="font-mono text-xs text-muted-foreground">
                      {r.reservationCode}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="text-sm">{ROOM_TYPE_LABEL[r.roomType] ?? r.roomType}</div>
                    <div className="text-xs text-muted-foreground">
                      {BOARD_TYPE_LABEL[r.boardType] ?? r.boardType.replace(/-/g, " ")}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm tabular-nums">
                    {r.adults}Y{r.children > 0 ? ` · ${r.children}Ç` : ""}
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setDetailGuest(r)}
                        aria-label="Detayları görüntüle"
                      >
                        <FileText className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEdit(r)}
                        aria-label="Rezervasyonu düzenle"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Detail dialog */}
      <Dialog open={!!detailGuest} onOpenChange={(open) => !open && setDetailGuest(null)}>
        {detailGuest && (
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                Oda {detailGuest.roomNumber} — {detailGuest.guestName}
              </DialogTitle>
              <DialogDescription>
                {detailGuest.reservationCode} &middot;{" "}
                {formatDate(detailGuest.checkIn)} → {formatDate(detailGuest.checkOut)}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Durum</span>
                  <Badge
                    variant="outline"
                    className={cn(STATUS_STYLE[detailGuest.status] ?? "")}
                  >
                    {STATUS_LABEL[detailGuest.status] ?? detailGuest.status}
                  </Badge>
                </div>
                <div className="flex gap-2">
                  {detailGuest.status === "confirmed" && (
                    <Button size="sm" onClick={() => handleStatusChange(detailGuest, "checked-in")}>
                      <LogIn className="h-4 w-4 mr-1" />
                      Giriş Yap
                    </Button>
                  )}
                  {detailGuest.status === "checked-in" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCheckOut(detailGuest)}
                    >
                      <LogOut className="h-4 w-4 mr-1" />
                      Çıkış Yap
                    </Button>
                  )}
                </div>
              </div>

              <Separator />

              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  Oda Detayları
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Tip</dt>
                  <dd>{ROOM_TYPE_LABEL[detailGuest.roomType] ?? detailGuest.roomType}</dd>
                  <dt className="text-muted-foreground">Kat</dt>
                  <dd>{detailGuest.floor}. Kat</dd>
                  <dt className="text-muted-foreground">Manzara</dt>
                  <dd>{detailGuest.view}</dd>
                  <dt className="text-muted-foreground">Yatak</dt>
                  <dd>{detailGuest.bedType}</dd>
                </dl>
              </div>

              <Separator />

              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  Konaklama
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Pansiyon</dt>
                  <dd>{BOARD_TYPE_LABEL[detailGuest.boardType] ?? detailGuest.boardType.replace(/-/g, " ")}</dd>
                  <dt className="text-muted-foreground">Yetişkin</dt>
                  <dd>{detailGuest.adults}</dd>
                  <dt className="text-muted-foreground">Çocuk</dt>
                  <dd>{detailGuest.children}</dd>
                </dl>
              </div>

              <Separator />

              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  İletişim
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">E-posta</dt>
                  <dd>
                    <a
                      href={`mailto:${detailGuest.email}`}
                      className="underline underline-offset-2 break-all"
                    >
                      {detailGuest.email}
                    </a>
                  </dd>
                  <dt className="text-muted-foreground">Telefon</dt>
                  <dd>{detailGuest.phone}</dd>
                </dl>
              </div>

              {detailGuest.notes && (
                <>
                  <Separator />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1.5">
                      Notlar
                    </p>
                    <p className="text-sm italic text-muted-foreground">
                      &ldquo;{detailGuest.notes}&rdquo;
                    </p>
                  </div>
                </>
              )}
            </div>

            <DialogFooter className="gap-2 sm:justify-between">
              <Button
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteTarget(detailGuest)}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Sil
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => openEdit(detailGuest)}>
                  <Pencil className="h-4 w-4 mr-1" />
                  Düzenle
                </Button>
                <Button variant="outline" onClick={() => setDetailGuest(null)}>
                  Kapat
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Create / edit dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Rezervasyonu Düzenle" : "Yeni Rezervasyon"}</DialogTitle>
            <DialogDescription>
              {editingId
                ? "Rezervasyon bilgilerini güncelleyin. Rezervasyon kodu değişmez."
                : "Rezervasyon kodu otomatik olarak oluşturulur. Misafirler oda numarası ve soyad ile giriş yapar."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="guestName">Misafir adı</Label>
                <Input
                  id="guestName"
                  placeholder="Ahmet & Ayşe Yılmaz"
                  value={form.guestName}
                  onChange={(e) => setField("guestName", e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="surname">Soyad (giriş için)</Label>
                <Input
                  id="surname"
                  placeholder="yilmaz"
                  value={form.surname}
                  onChange={(e) => setField("surname", e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="roomNumber">Oda numarası</Label>
                <Input
                  id="roomNumber"
                  placeholder="204"
                  value={form.roomNumber}
                  onChange={(e) => setField("roomNumber", e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Oda tipi</Label>
                <Select value={form.roomType} onValueChange={(v) => setField("roomType", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROOM_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Pansiyon</Label>
                <Select value={form.boardType} onValueChange={(v) => setField("boardType", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BOARD_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="checkIn">Giriş tarihi</Label>
                <Input
                  id="checkIn"
                  type="date"
                  value={form.checkIn}
                  onChange={(e) => setField("checkIn", e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="checkOut">Çıkış tarihi</Label>
                <Input
                  id="checkOut"
                  type="date"
                  value={form.checkOut}
                  onChange={(e) => setField("checkOut", e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="adults">Yetişkin</Label>
                <Input
                  id="adults"
                  type="number"
                  min={1}
                  max={12}
                  value={form.adults}
                  onChange={(e) => setField("adults", Number(e.target.value))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="children">Çocuk</Label>
                <Input
                  id="children"
                  type="number"
                  min={0}
                  max={12}
                  value={form.children}
                  onChange={(e) => setField("children", Number(e.target.value))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="floor">Kat</Label>
                <Input
                  id="floor"
                  type="number"
                  min={0}
                  value={form.floor}
                  onChange={(e) => setField("floor", Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="view">Manzara</Label>
                <Input
                  id="view"
                  placeholder="Deniz Manzaralı"
                  value={form.view}
                  onChange={(e) => setField("view", e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="bedType">Yatak tipi</Label>
                <Input
                  id="bedType"
                  placeholder="King Yatak"
                  value={form.bedType}
                  onChange={(e) => setField("bedType", e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="email">E-posta</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="misafir@ornek.com"
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="phone">Telefon</Label>
                <Input
                  id="phone"
                  placeholder="+90 555 000 00 00"
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="notes">Notlar</Label>
              <Textarea
                id="notes"
                placeholder="Özel istekler, alerjiler…"
                rows={2}
                value={form.notes}
                onChange={(e) => setField("notes", e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              İptal
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Kaydediliyor..." : editingId ? "Değişiklikleri Kaydet" : "Rezervasyon Oluştur"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Check-out with open orders confirm dialog */}
      <Dialog open={!!checkoutWarning} onOpenChange={(open) => !open && setCheckoutWarning(null)}>
        {checkoutWarning && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Açık Oda Servisi Siparişleri</DialogTitle>
              <DialogDescription>
                Oda {checkoutWarning.reservation.roomNumber} (
                {checkoutWarning.reservation.guestName}) için hâlâ{" "}
                {checkoutWarning.openOrders} açık oda servisi siparişi bulunuyor. Çıkış
                yapıldığında misafirin portal erişimi sona ereceğinden siparişleri takip
                edemez veya iptal edemez.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCheckoutWarning(null)}>
                İptal
              </Button>
              <Button
                onClick={() => {
                  const reservation = checkoutWarning.reservation
                  setCheckoutWarning(null)
                  handleStatusChange(reservation, "checked-out")
                }}
              >
                <LogOut className="h-4 w-4 mr-1" />
                Yine de Çıkış Yap
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Delete confirm dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        {deleteTarget && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Rezervasyonu Sil</DialogTitle>
              <DialogDescription>
                Oda {deleteTarget.roomNumber} ({deleteTarget.guestName}) için{" "}
                {deleteTarget.reservationCode} numaralı rezervasyonu silmek istiyor musunuz?
                Misafir artık portala giriş yapamayacaktır. Bu işlem geri alınamaz.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                İptal
              </Button>
              <Button variant="destructive" onClick={handleDelete}>
                <Trash2 className="h-4 w-4 mr-1" />
                Sil
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
