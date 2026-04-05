"use client"

import Link from "next/link"
import { Settings } from "lucide-react"
import { usePathname } from "next/navigation"
import { NAV_ITEMS } from "./nav-items"

const PAGE_TITLES: Record<string, string> = {
  "/": "home",
  "/feed": "feed",
  "/reports": "reports",
  "/settings": "settings",
}

function getTitle(pathname: string): string {
  for (const [path, title] of Object.entries(PAGE_TITLES)) {
    if (path === "/" ? pathname === "/" : pathname.startsWith(path)) {
      return title
    }
  }
  return "ledger"
}

export function TopBar() {
  const pathname = usePathname()
  const title = getTitle(pathname)

  return (
    <header className="md:hidden sticky top-0 z-40 h-12 bg-background/80 backdrop-blur-sm border-b border-border flex items-center justify-between px-4">
      <span className="text-sm font-medium text-foreground">{title}</span>
      <Link
        href="/settings"
        className="text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Settings"
      >
        <Settings size={18} strokeWidth={1.5} />
      </Link>
    </header>
  )
}
