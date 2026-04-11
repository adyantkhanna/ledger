/** Default categories seeded for every new user */
export const DEFAULT_CATEGORIES = [
  { name: "Food & Drink",    icon: "🍔", color: "#f59e0b" },
  { name: "Groceries",       icon: "🛒", color: "#22c55e" },
  { name: "Transport",       icon: "🚗", color: "#3b82f6" },
  { name: "Rent & Housing",  icon: "🏠", color: "#8b5cf6" },
  { name: "Utilities",       icon: "💡", color: "#6b7280" },
  { name: "Entertainment",   icon: "🎬", color: "#ec4899" },
  { name: "Health",          icon: "💊", color: "#ef4444" },
  { name: "Shopping",        icon: "🛍️", color: "#f97316" },
  { name: "Travel",          icon: "✈️", color: "#06b6d4" },
  { name: "Subscriptions",   icon: "📱", color: "#a78bfa" },
  { name: "Income",          icon: "💵", color: "#22c55e" },
  { name: "Transfers",       icon: "↔️", color: "#6b7280" },
  { name: "Other",           icon: "📌", color: "#6b6b6b" },
] as const

/**
 * Maps Plaid's category strings to our default category names.
 *
 * Covers two taxonomies:
 * 1. Legacy `category` array, joined with commas (e.g. "Food and Drink, Restaurants")
 * 2. `personal_finance_category.primary` (e.g. "LOAN_PAYMENTS", "TRANSFER_OUT")
 *    — Plaid's newer taxonomy, preferred when present.
 */
export const PLAID_CATEGORY_MAP: Record<string, string> = {
  // ---- Legacy category strings ----
  "Food and Drink": "Food & Drink",
  "Food and Drink, Restaurants": "Food & Drink",
  "Food and Drink, Fast Food": "Food & Drink",
  "Food and Drink, Coffee Shop": "Food & Drink",
  "Food and Drink, Groceries": "Groceries",
  "Shops, Groceries": "Groceries",
  "Travel": "Transport",
  "Travel, Airlines and Aviation Services": "Travel",
  "Travel, Car Service": "Transport",
  "Travel, Gas Stations": "Transport",
  "Travel, Parking": "Transport",
  "Travel, Public Transportation Services": "Transport",
  "Travel, Taxi": "Transport",
  "Transfer, Venmo": "Transfers",
  "Transfer": "Transfers",
  "Payment": "Transfers",
  "Payment, Rent": "Rent & Housing",
  "Service, Insurance": "Health",
  "Healthcare, Pharmacies": "Health",
  "Healthcare, Hospitals": "Health",
  "Healthcare, Dentists": "Health",
  "Recreation, Gyms and Fitness Centers": "Health",
  "Entertainment": "Entertainment",
  "Recreation": "Entertainment",
  "Shops": "Shopping",
  "Shops, Clothing and Accessories": "Shopping",
  "Shops, Electronics": "Shopping",
  "Subscription": "Subscriptions",
  "Service, Telecommunication Services": "Subscriptions",
  "Deposit": "Income",
  "Payroll": "Income",

  // ---- personal_finance_category.primary (Plaid's newer taxonomy) ----
  // Critical: payments between your own accounts (credit card autopay,
  // bank transfers) must map to "Transfers" so they are excluded from
  // spend/income totals in monthly summaries.
  "LOAN_PAYMENTS": "Transfers",
  "TRANSFER_IN": "Transfers",
  "TRANSFER_OUT": "Transfers",
  "INCOME": "Income",
  "BANK_FEES": "Other",
  "FOOD_AND_DRINK": "Food & Drink",
  "GENERAL_MERCHANDISE": "Shopping",
  "HOME_IMPROVEMENT": "Shopping",
  "MEDICAL": "Health",
  "PERSONAL_CARE": "Health",
  "GENERAL_SERVICES": "Other",
  "GOVERNMENT_AND_NON_PROFIT": "Other",
  "TRANSPORTATION": "Transport",
  "TRAVEL": "Travel",
  "RENT_AND_UTILITIES": "Rent & Housing",
  "ENTERTAINMENT": "Entertainment",
}

export function mapPlaidCategory(plaidCategory: string | null): string {
  if (!plaidCategory) return "Other"
  // Try exact match first
  if (PLAID_CATEGORY_MAP[plaidCategory]) return PLAID_CATEGORY_MAP[plaidCategory]
  // Try prefix match
  const prefix = plaidCategory.split(",")[0].trim()
  if (PLAID_CATEGORY_MAP[prefix]) return PLAID_CATEGORY_MAP[prefix]
  return "Other"
}
