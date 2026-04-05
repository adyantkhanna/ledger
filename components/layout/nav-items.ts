export const NAV_ITEMS = [
  { href: "/",        label: "Home",    icon: "home"    },
  { href: "/feed",    label: "Feed",    icon: "list"    },
  { href: "/reports", label: "Reports", icon: "bar-chart" },
] as const

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"]
