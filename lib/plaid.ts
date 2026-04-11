import {
  Configuration,
  PlaidApi,
  PlaidEnvironments,
  Products,
  CountryCode,
} from "plaid"

const env = (process.env.PLAID_ENV ?? "sandbox") as keyof typeof PlaidEnvironments

// Prefer per-env secret names, fall back to a generic PLAID_SECRET for
// backward compatibility with older deploys.
const secret =
  (env === "production"
    ? process.env.PLAID_SECRET_PRODUCTION
    : process.env.PLAID_SECRET_SANDBOX) ?? process.env.PLAID_SECRET

const configuration = new Configuration({
  basePath: PlaidEnvironments[env] ?? PlaidEnvironments.sandbox,
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
      "PLAID-SECRET": secret,
    },
  },
})

export const plaidClient = new PlaidApi(configuration)

export const PLAID_PRODUCTS: Products[] = [Products.Transactions]
export const PLAID_COUNTRY_CODES: CountryCode[] = [CountryCode.Us]
