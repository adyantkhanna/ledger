/** Format a number as USD currency */
export function formatCurrency(amount: number, opts?: { compact?: boolean }): string {
  if (opts?.compact && Math.abs(amount) >= 1000) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(amount)
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

/** Format a date as "Apr 3" */
export function formatDate(date: string | Date): string {
  // Appending T00:00:00 forces local-midnight parsing; a bare YYYY-MM-DD is parsed as UTC.
  const d = typeof date === "string" ? new Date(date + "T00:00:00") : date
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

/** Format a date as "April 2026" */
export function formatMonthYear(year: number, month: number): string {
  return new Date(year, month - 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })
}

/** Returns "Today", "Yesterday", or formatted date */
export function formatRelativeDate(date: string): string {
  const today = new Date()
  const d = new Date(date + "T00:00:00")
  const todayStr = today.toISOString().split("T")[0]
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayStr = yesterday.toISOString().split("T")[0]

  if (date === todayStr) return "Today"
  if (date === yesterdayStr) return "Yesterday"
  return formatDate(date)
}

/** Current year/month */
export function currentYearMonth(): { year: number; month: number } {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

/** Days elapsed and remaining in a month */
export function monthProgress(year: number, month: number): { elapsed: number; total: number; pct: number } {
  const now = new Date()
  const total = new Date(year, month, 0).getDate()
  const isCurrentMonth =
    now.getFullYear() === year && now.getMonth() + 1 === month
  const elapsed = isCurrentMonth ? now.getDate() : total
  return { elapsed, total, pct: elapsed / total }
}
