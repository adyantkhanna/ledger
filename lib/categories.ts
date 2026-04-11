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
 * Maps Plaid's category identifiers to our default category names.
 *
 * Covers three taxonomies, checked in order:
 * 1. `personal_finance_category.detailed` — most specific, e.g.
 *    "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT". We rely on this to distinguish
 *    "real transfers" (credit card autopay, moves between own accounts,
 *    investment contributions) from peer-to-peer payments like Venmo that
 *    Plaid buckets into the same primary but are usually real spend.
 * 2. `personal_finance_category.primary` — e.g. "FOOD_AND_DRINK". Used when
 *    `detailed` has no mapping or is missing. Intentionally excludes the
 *    blunt `TRANSFER_IN` / `TRANSFER_OUT` / `LOAN_PAYMENTS` buckets so that
 *    ambiguous rows fall through to "Other" rather than being silently
 *    excluded from spend totals.
 * 3. Legacy `category` array joined with commas (e.g. "Food and Drink,
 *    Restaurants"). Mostly irrelevant for modern Plaid items which always
 *    populate `personal_finance_category`, but kept as a safety net.
 */
export const PLAID_CATEGORY_MAP: Record<string, string> = {
  // ---- personal_finance_category.detailed ----
  // Explicit "true transfers" — these are balance movements, not spend.
  // Narrower than you might expect: we deliberately do NOT include
  // TRANSFER_*_ACCOUNT_TRANSFER. Plaid's ML applies that bucket to p2p
  // payment services (Venmo, Zelle, Cash App, PayPal) as well as
  // genuine same-bank transfers, so trusting it auto-excludes too many
  // real expenses. Users can still tag true inter-account moves manually;
  // doing so creates a merchant_category_rule that catches future ones.
  "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT": "Transfers",
  "TRANSFER_IN_SAVINGS": "Transfers",
  "TRANSFER_OUT_SAVINGS": "Transfers",
  "TRANSFER_IN_INVESTMENT_AND_RETIREMENT_FUNDS": "Transfers",
  "TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS": "Transfers",
  // Income sub-categories (in case primary INCOME isn't set)
  "INCOME_WAGES": "Income",
  "INCOME_DIVIDENDS": "Income",
  "INCOME_INTEREST_EARNED": "Income",
  "INCOME_RETIREMENT_PENSION": "Income",
  "INCOME_TAX_REFUND": "Income",
  "INCOME_OTHER_INCOME": "Income",
  // NOTE intentionally *not* mapped to Transfers:
  //   TRANSFER_OUT_OTHER_TRANSFER_OUT / TRANSFER_IN_OTHER_TRANSFER_IN
  //     — Venmo, Zelle, Cash App. Usually real expenses or income.
  //   LOAN_PAYMENTS_CAR_PAYMENT / LOAN_PAYMENTS_MORTGAGE_PAYMENT /
  //   LOAN_PAYMENTS_STUDENT_LOAN_PAYMENT / LOAN_PAYMENTS_PERSONAL_LOAN_PAYMENT
  //     — real expenses that should count toward spend.
  //   TRANSFER_OUT_WITHDRAWAL — ATM withdrawal, arguably spend.
  // These fall through to "Other" so the user can categorize manually.

  // ---- personal_finance_category.primary ----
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
  // Deliberately no TRANSFER_IN / TRANSFER_OUT / LOAN_PAYMENTS here —
  // those need `detailed` resolution above to avoid false transfers.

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
  // Removed the blunt "Transfer" / "Transfer, Venmo" / "Payment" legacy
  // entries for the same reason we removed the primary ones: they caught
  // Venmo-style real expenses as transfers.
}

/**
 * Resolves Plaid's category fields to one of our default category names.
 * Tries each candidate in order and returns the first mapping hit. Falls
 * back to "Other" if nothing matches.
 *
 * Typical call from the sync route:
 *   mapPlaidCategory(
 *     tx.personal_finance_category?.detailed ?? null,
 *     tx.personal_finance_category?.primary ?? null,
 *     tx.category?.[0] ?? null
 *   )
 */
export function mapPlaidCategory(...candidates: Array<string | null>): string {
  for (const candidate of candidates) {
    if (!candidate) continue
    // Exact match
    if (PLAID_CATEGORY_MAP[candidate]) return PLAID_CATEGORY_MAP[candidate]
    // Prefix match on comma (legacy strings)
    const prefix = candidate.split(",")[0].trim()
    if (prefix !== candidate && PLAID_CATEGORY_MAP[prefix]) {
      return PLAID_CATEGORY_MAP[prefix]
    }
  }
  return "Other"
}
