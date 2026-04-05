"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, List, BarChart2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { NAV_ITEMS } from "./nav-items"

const ICONS = {
  home: Home,
  list: List,
  "bar-chart": BarChart2,
}

export function BottomNav() {
  const pathname = usePathname()

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 h-[52px] bg-sidebar border-t border-border flex items-center justify-around px-2">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon as keyof typeof ICONS]
        const active =
          item.href === "/"
            ? pathname === "/"
            : pathname.startsWith(item.href)

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-md transition-colors",
              active ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <Icon
              size={20}
              strokeWidth={active ? 2 : 1.5}
              className={active ? "text-primary" : undefined}
            />
            <span className="text-[10px] tracking-wide">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
