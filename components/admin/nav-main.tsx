"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, type LucideIcon } from "lucide-react"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"

function isPathActive(pathname: string, url: string) {
  return pathname === url || pathname.startsWith(`${url}/`)
}

export function NavMain({
  items,
}: {
  items: {
    title: string
    url: string
    icon?: LucideIcon
    isActive?: boolean
    items?: {
      title: string
      url: string
      badge?: number
    }[]
  }[]
}) {
  const pathname = usePathname()
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({})
  const [prevPathname, setPrevPathname] = React.useState(pathname)

  if (prevPathname !== pathname) {
    setPrevPathname(pathname)
    setOpenGroups((prev) => {
      const next = { ...prev }

      for (const item of items) {
        const groupIsActive = item.items?.some((subItem) => isPathActive(pathname, subItem.url))

        if (groupIsActive) {
          next[item.title] = true
        }
      }

      return next
    })
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Platform</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          // Entries without sub-items render as a plain link (e.g. Dashboard).
          if (!item.items?.length) {
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton asChild tooltip={item.title} isActive={pathname === item.url}>
                  <Link href={item.url}>
                    {item.icon && <item.icon />}
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          }

          const groupIsActive = item.items.some((subItem) => isPathActive(pathname, subItem.url))
          const isOpen = openGroups[item.title] ?? groupIsActive ?? item.isActive ?? false
          const groupBadge = item.items.reduce(
            (sum, subItem) => sum + (subItem.badge && subItem.badge > 0 ? subItem.badge : 0),
            0
          )

          return (
            <Collapsible
              key={item.title}
              asChild
              open={isOpen}
              onOpenChange={(open) =>
                setOpenGroups((prev) => ({
                  ...prev,
                  [item.title]: open,
                }))
              }
              className="group/collapsible"
            >
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton tooltip={item.title} isActive={groupIsActive}>
                    {item.icon && <item.icon />}
                    <span className="truncate">{item.title}</span>
                    {!isOpen && groupBadge > 0 ? (
                      <span className="ml-auto shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300 group-data-[collapsible=icon]:hidden">
                        {groupBadge}
                      </span>
                    ) : null}
                    <ChevronRight
                      className={
                        !isOpen && groupBadge > 0
                          ? "transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
                          : "ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
                      }
                    />
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub>
                    {item.items.map((subItem) => (
                      <SidebarMenuSubItem key={subItem.title}>
                        <SidebarMenuSubButton asChild isActive={isPathActive(pathname, subItem.url)}>
                          <Link href={subItem.url}>
                            <span className="truncate">{subItem.title}</span>
                            {subItem.badge && subItem.badge > 0 ? (
                              <span className="ml-auto shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                                {subItem.badge}
                              </span>
                            ) : null}
                          </Link>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </Collapsible>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
