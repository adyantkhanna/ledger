import { LoginForm } from "@/components/auth/login-form"
import { Metadata } from "next"

export const metadata: Metadata = { title: "Sign in — Ledger" }

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8">
        {/* Wordmark */}
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            ledger
          </h1>
          <p className="text-sm text-muted-foreground">
            your personal finance tracker
          </p>
        </div>

        <LoginForm searchParams={searchParams} />
      </div>
    </main>
  )
}
