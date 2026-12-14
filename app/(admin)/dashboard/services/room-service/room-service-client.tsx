"use client"

import { useState, useMemo } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { Plus, Pencil, Trash2, X } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { type RoomServiceItem, type RoomServiceCategory } from "@/lib/types/room-service"
import {
  createRoomServiceItem,
  updateRoomServiceItem,
  deleteRoomServiceItem,
  setRoomServiceItemAvailability,
  createRoomServiceCategory,
} from "@/lib/actions/room-service-items"

const EMPTY_FORM: Omit<RoomServiceItem, "id"> = {
  name: "",
  description: "",
  price: 0,
  category: "",
}

export default function RoomServiceClient({
  initialItems,
  initialCategories,
}: {
  initialItems: RoomServiceItem[]
  initialCategories: RoomServiceCategory[]
}) {
  const [items, setItems] = useState<RoomServiceItem[]>(initialItems)
  const [categories, setCategories] = useState<RoomServiceCategory[]>(initialCategories)
  const [activeTab, setActiveTab] = useState<string>("all")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editingItem, setEditingItem] = useState<RoomServiceItem | null>(null)
  const [form, setForm] = useState<Omit<RoomServiceItem, "id">>(EMPTY_FORM)
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState("")

  const tabs = useMemo(
    () => [
      { value: "all", label: "Tümü" },
      ...categories.map((c) => ({ value: c.id, label: c.label })),
    ],
    [categories]
  )

  const categoryLabel = (id: string) => categories.find((c) => c.id === id)?.label ?? id

  const filtered = useMemo(
    () => (activeTab === "all" ? items : items.filter((i) => i.category === activeTab)),
    [items, activeTab]
  )

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: items.length }
    items.forEach((i) => { c[i.category] = (c[i.category] || 0) + 1 })
    return c
  }, [items])

  function openAdd() {
    setEditingItem(null)
    setForm({ ...EMPTY_FORM, category: categories[0]?.id ?? "" })
    setAddingCategory(false)
    setDialogOpen(true)
  }

  function openEdit(item: RoomServiceItem) {
    setEditingItem(item)
    setForm({ name: item.name, description: item.description, price: item.price, category: item.category })
    setAddingCategory(false)
    setDialogOpen(true)
  }

  function handleAddCategory() {
    const trimmed = newCategoryName.trim()
    if (!trimmed) return
    const id = trimmed.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")
    if (!categories.some((c) => c.id === id)) {
      setCategories((prev) => [...prev, { id, label: trimmed, orderIndex: prev.length }])
      toast.promise(createRoomServiceCategory(id, trimmed), { loading: "Ekleniyor...", success: "Kategori eklendi", error: "Eklenemedi" })
    }
    setForm((p) => ({ ...p, category: id }))
    setAddingCategory(false)
    setNewCategoryName("")
  }

  function handleSave() {
    if (!form.name.trim() || !form.category) return
    if (editingItem) {
      const updated = { ...editingItem, ...form }
      setItems((prev) => prev.map((i) => (i.id === editingItem.id ? updated : i)))
      setDialogOpen(false)
      toast.promise(updateRoomServiceItem(editingItem.id, form), {
        loading: "Kaydediliyor...", success: "Ürün güncellendi", error: "Kaydedilemedi",
      })
    } else {
      const newItem: RoomServiceItem = { id: crypto.randomUUID(), ...form }
      setItems((prev) => [...prev, newItem])
      setDialogOpen(false)
      toast.promise(createRoomServiceItem(newItem), {
        loading: "Kaydediliyor...", success: "Ürün eklendi", error: "Eklenemedi",
      })
    }
  }

  function handleAvailabilityToggle(item: RoomServiceItem, isAvailable: boolean) {
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isAvailable } : i)))
    toast.promise(setRoomServiceItemAvailability(item.id, isAvailable), {
      loading: "Güncelleniyor...",
      success: `"${item.name}" artık ${isAvailable ? "mevcut" : "tükendi"}`,
      error: "Stok durumu güncellenemedi",
    })
  }

  function handleDelete() {
    if (!deleteId) return
    const id = deleteId
    const item = items.find((i) => i.id === id)
    setItems((prev) => prev.filter((i) => i.id !== id))
    setDeleteId(null)
    toast.promise(deleteRoomServiceItem(id), {
      loading: "Siliniyor...", success: `"${item?.name}" silindi`, error: "Silinemedi",
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Oda Servisi</h1>
          <p className="text-sm text-muted-foreground mt-1">Yiyecek, içecek ve oda içi servis ürünlerini yönetin</p>
        </div>
        <Button onClick={openAdd}>
          <Plus className="h-4 w-4 mr-2" />Ürün Ekle
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex-wrap h-auto gap-1">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              {tab.label}
              <Badge variant="secondary" className="text-xs h-5 px-1.5">{counts[tab.value] ?? 0}</Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ad</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Fiyat</TableHead>
                  <TableHead className="hidden lg:table-cell">Açıklama</TableHead>
                  <TableHead className="w-[110px]">Mevcut</TableHead>
                  <TableHead className="w-[90px] text-right">İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id} className={item.isAvailable === false ? "opacity-60" : undefined}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{categoryLabel(item.category)}</Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {item.price === 0 ? <Badge variant="secondary">Ücretsiz</Badge> : `$${item.price.toFixed(2)}`}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground text-sm max-w-xs truncate">
                      {item.description}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={item.isAvailable !== false}
                          onCheckedChange={(checked) => handleAvailabilityToggle(item, checked)}
                          aria-label={`${item.name} mevcut durumunu değiştir`}
                        />
                        {item.isAvailable === false && (
                          <Badge variant="secondary" className="text-xs">Tükendi</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(item)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteId(item.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-10">
                      Bu kategoride ürün bulunmuyor
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingItem ? "Ürünü Düzenle" : "Yeni Ürün Ekle"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="name">Ad</Label>
              <Input id="name" value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="örn. Kulüp Sandviç"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Açıklama</Label>
              <Textarea id="description" value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Kısa açıklama" rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="price">Fiyat ($)</Label>
                <Input id="price" type="number" min="0" step="0.01" value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: parseFloat(e.target.value) || 0 }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Kategori</Label>
                {addingCategory ? (
                  <div className="flex gap-2">
                    <Input autoFocus value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="örn. Tatlılar"
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddCategory() } }} />
                    <Button type="button" size="icon" variant="default" onClick={handleAddCategory} disabled={!newCategoryName.trim()}><Plus className="h-4 w-4" /></Button>
                    <Button type="button" size="icon" variant="ghost" onClick={() => { setAddingCategory(false); setNewCategoryName("") }}><X className="h-4 w-4" /></Button>
                  </div>
                ) : (
                  <Select value={form.category} onValueChange={(v) => {
                    if (v === "__add_new__") { setAddingCategory(true); setNewCategoryName("") }
                    else setForm((p) => ({ ...p, category: v }))
                  }}>
                    <SelectTrigger><SelectValue placeholder="Kategori seçin" /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                      <SelectSeparator />
                      <SelectItem value="__add_new__">
                        <span className="flex items-center gap-2 text-muted-foreground"><Plus className="h-3.5 w-3.5" />Kategori Ekle...</span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>İptal</Button>
            <Button onClick={handleSave} disabled={!form.name.trim() || !form.category}>
              {editingItem ? "Kaydet" : "Ürün Ekle"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ürünü Sil</AlertDialogTitle>
            <AlertDialogDescription>Bu işlem ürünü oda servisinden kalıcı olarak kaldıracaktır.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
