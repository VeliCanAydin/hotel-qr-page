"use client"

import { Fragment } from "react"
import { usePathname } from "next/navigation"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { ADMIN_PAGE_PERMISSIONS } from "@/lib/permissions"

const PATH_LABELS: Record<string, string> = Object.fromEntries(
  ADMIN_PAGE_PERMISSIONS.map((page) => [page.href, page.label])
)

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Kontrol Paneli",
  content: "İçerik",
  services: "Hizmetler",
  orders: "Siparişler",
  events: "Etkinlikler",
  guests: "Misafirler",
  settings: "Ayarlar",
  insights: "Analizler",
  list: "Liste",
  create: "Yeni Oluştur",
  "room-service": "Oda Servisi",
  "room-service-orders": "Oda Servisi Siparişleri",
  restaurant: "Restoran",
  bars: "Barlar",
  "hotel-info": "Otel Bilgileri",
  "kids-care": "Çocuk Kulübü",
  "nearby-guide": "Yakın Çevre Rehberi",
  spa: "Spa",
  "beach-pools": "Plaj ve Havuzlar",
  wellness: "Wellness",
  translations: "Çeviriler",
  feedback: "Geri Bildirimler",
  "support-requests": "Destek Talepleri",
  notifications: "Bildirimler",
  ai: "Yapay Zeka Asistanı",
  "access-control": "Erişim Kontrolü",
}

export function AdminBreadcrumb() {
  const pathname = usePathname()
  const segments = pathname.split("/").filter(Boolean)

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {segments.map((segment, index) => {
          const href = "/" + segments.slice(0, index + 1).join("/")
          const label = PATH_LABELS[href] ?? SEGMENT_LABELS[segment] ?? segment
          const isLast = index === segments.length - 1
          const isFirst = index === 0

          return (
            <Fragment key={href}>
              {!isFirst && <BreadcrumbSeparator key={`sep-${href}`} className="hidden md:block" />}
              <BreadcrumbItem
                key={href}
                className={!isFirst ? "hidden md:block" : ""}
              >
                {isLast ? (
                  <BreadcrumbPage>{label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={href}>{label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
