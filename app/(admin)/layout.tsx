import { Suspense } from "react"
import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import { Manrope } from "next/font/google"
import { verifyToken } from "@/lib/auth"
import { RootProviders } from "@/components/root-providers"
import "../globals.css"
import { AppSidebar } from "@/components/admin/app-sidebar"
import { getAllowedPageHrefs } from '@/lib/page-access'
import { getAdminUserById, getSidebarBadgeCounts } from '@/lib/queries/admin-operations'
import { AdminBreadcrumb } from "@/components/admin/admin-breadcrumb"
import { AdminPushToggle } from "@/components/admin/admin-push-toggle"
import { Separator } from "@/components/ui/separator"
import { Toaster } from "@/components/ui/sonner"
import {
    SidebarInset,
    SidebarProvider,
    SidebarTrigger,
} from "@/components/ui/sidebar"

const manrope = Manrope({
    weight: ["400", "500", "700"],
    subsets: ["latin"],
})

export const viewport: Viewport = {
    themeColor: "#1e3a5f",
    width: "device-width",
    initialScale: 1,
}

export const metadata: Metadata = {
    title: "Dosinia Luxury Hotel — Yönetim Paneli",
    description: "Dosinia Luxury Resort dijital misafir deneyimi yönetim paneli.",
    icons: {
        icon: "/icons/icon-128x128.png",
        apple: "/icons/icon-128x128.png",
    },
}

// Reads the admin session (cookies + DB), so it renders inside the layout's
// <Suspense> boundary; dashboard pages are covered by the same boundary.
async function AdminShell({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const cookieStore = await cookies()
    const session = cookieStore.get("admin-session")?.value
    const token = session ? await verifyToken(session) : null
    const roleName = token?.roleName ?? ""
    const allowedSet = token
        ? await getAllowedPageHrefs({ userId: token.userId, roleName })
        : new Set<string>()
    const allowedPageKeys = token ? Array.from(allowedSet) : undefined

    const [badgeCounts, userRow] = await Promise.all([
        token ? getSidebarBadgeCounts(allowedSet) : Promise.resolve({}),
        token?.userId ? getAdminUserById(token.userId).catch(() => null) : Promise.resolve(null),
    ])

    let currentUser = token ? { name: token.email?.split('@')[0] ?? token.email, email: token.email } : undefined
    if (userRow) {
        // schema may not have a 'name' column; show email as primary identifier
        currentUser = { name: userRow.email, email: userRow.email }
    }

    return (
        <SidebarProvider>
            <AppSidebar
                roleName={roleName}
                allowedPageKeys={allowedPageKeys}
                badgeCounts={badgeCounts}
                user={currentUser}
            />
            <SidebarInset>
                <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
                    <div className="flex items-center gap-2 px-4">
                        <SidebarTrigger className="-ml-1" />
                        <Separator
                            orientation="vertical"
                            className="mr-2 data-[orientation=vertical]:h-4"
                        />
                        <AdminBreadcrumb />
                    </div>
                    {token ? (
                        <div className="ml-auto pr-4">
                            <AdminPushToggle />
                        </div>
                    ) : null}
                </header>
                <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
                    {children}
                </div>
            </SidebarInset>
            <Toaster richColors position="bottom-right" />
        </SidebarProvider>
    );
}

// Root layout for the admin panel — owns <html>/<body> (the guest surfaces
// have their own root layout under app/[locale]). The dashboard is single-language
// Turkish (`lang="tr"`).
export default function AdminLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="tr" suppressHydrationWarning className={manrope.className}>
            <body>
                <RootProviders>
                    <Suspense>
                        <AdminShell>{children}</AdminShell>
                    </Suspense>
                </RootProviders>
            </body>
        </html>
    );
}
