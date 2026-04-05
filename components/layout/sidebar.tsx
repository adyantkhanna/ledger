"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, List, BarChart2, Settings } from "lucide-react"
import { cn } from "@/lib/utils"
import { NAV_ITEMS } from "./nav-items"

const ICONS = {
  home: Home,
  list: List,
  "bar-chart": BarChart2,
}

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="hidden md:flex flex-col w-[220px] shrink-0 h-screen sticky top-0 border-r border-border bg-sidebar">
      {/* Wordmark */}
      <div className="px-5 py-5 border-b border-border">
        <span className="text-lg font-semibold tracking-tight text-foreground">
          ledger
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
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
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                active
                  ? "bg-accent text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              )}
            >
              <Icon size={16} strokeWidth={active ? 2 : 1.5} />
              {item.label}
              {active && (
                <span className="ml-auto w-1 h-1 rounded-full bg-primary" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Settings */}
      <div className="px-3 py-4 border-t border-border">
        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
            pathname.startsWith("/settings")
              ? "bg-accent text-foreground font-medium"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
          )}
        >
          <Settings size={16} strokeWidth={1.5} />
          Settings
        </Link>
      </div>
    </aside>
  )
}
