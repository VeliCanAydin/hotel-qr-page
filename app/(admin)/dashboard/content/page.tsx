import Link from "next/link"
import { ArrowRight, Hotel, Baby, TreePalm, Flower, Languages, MapPinned, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

const contentSections = [
  {
    title: "Otel Bilgileri",
    description: "İletişim bilgileri, Wi-Fi, giriş-çıkış saatleri ve otel politikaları.",
    href: "/dashboard/content/hotel-info",
    icon: Hotel,
    accent: "text-blue-500",
    status: "Yayında",
  },
  {
    title: "Çocuk Kulübü",
    description: "Çocuk kulübü hizmetleri, detayları ve haftalık aktivite programları.",
    href: "/dashboard/content/kids-care",
    icon: Baby,
    accent: "text-amber-500",
    status: "Yayında",
  },
  {
    title: "Plaj ve Havuzlar",
    description: "Özel plaj, havuz çalışma saatleri ve misafir bilgilendirme notları.",
    href: "/dashboard/content/beach-pools",
    icon: TreePalm,
    accent: "text-cyan-500",
    status: "Yayında",
  },
  {
    title: "Spa Hizmetleri",
    description: "Spa hizmetleri, bakımlar ve rezervasyon kuralları.",
    href: "/dashboard/content/spa",
    icon: Flower,
    accent: "text-violet-500",
    status: "Yayında",
  },
  {
    title: "Wellness Hizmetleri",
    description: "Fitness, hareket ve günlük wellness aktiviteleri.",
    href: "/dashboard/content/wellness",
    icon: Sparkles,
    accent: "text-emerald-500",
    status: "Yayında",
  },
  {
    title: "Yakın Çevre Rehberi",
    description: "Yakındaki temel ihtiyaç noktaları ve turistik yerler.",
    href: "/dashboard/content/nearby-guide",
    icon: MapPinned,
    accent: "text-rose-500",
    status: "Yeni",
  },
  {
    title: "Çeviriler",
    description: "Misafir arayüzü için Türkçe, Almanca ve Rusça içerik çevirileri.",
    href: "/dashboard/content/translations",
    icon: Languages,
    accent: "text-indigo-500",
    status: "Yeni",
  },
]

export default function ContentManagementOverviewPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">İçerik Yönetimi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Misafirlere sunulan tüm içerikleri tek bir yerden yönetin.
          </p>
        </div>
        <Badge variant="outline" className="w-fit rounded-full px-3 py-1">
          7 bölüm
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {contentSections.map((section) => {
          const Icon = section.icon

          return (
            <Card key={section.href} className="h-full transition-colors hover:bg-accent/40">
              <CardHeader className="space-y-3 pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-muted p-2">
                      <Icon className={`h-5 w-5 ${section.accent}`} />
                    </div>
                    <div>
                      <CardTitle className="text-base">{section.title}</CardTitle>
                      <CardDescription className="mt-0.5 text-xs">{section.description}</CardDescription>
                    </div>
                  </div>
                  <Badge variant={section.status === "Yeni" ? "default" : "secondary"} className="rounded-full">
                    {section.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" size="sm" className="w-full rounded-full">
                  <Link href={section.href}>
                    Yönet
                    <ArrowRight className="ml-2 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}