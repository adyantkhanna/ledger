"use client"

import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { use } from "react"

interface LoginFormProps {
  searchParams: Promise<{ error?: string }>
}

export function LoginForm({ searchParams }: LoginFormProps) {
  const params = use(searchParams)
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(
    params.error === "unauthorized" ? "This email is not authorized." : null
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const { error: authError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (authError) {
      setError(authError.message)
      setLoading(false)
      return
    }

    setSent(true)
    setLoading(false)
  }

  if (sent) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 space-y-3">
        <p className="text-sm font-medium text-foreground">Check your email</p>
        <p className="text-sm text-muted-foreground">
          We sent a login link to{" "}
          <span className="text-foreground">{email}</span>. Click the link to
          sign in. It expires in 1 hour.
        </p>
        <button
          onClick={() => { setSent(false); setEmail("") }}
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          Use a different email
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-border bg-card p-6 space-y-5"
    >
      <div className="space-y-2">
        <Label htmlFor="email" className="text-xs text-muted-foreground uppercase tracking-wider">
          Email
        </Label>
        <Input
          id="email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          autoFocus
          className="bg-background border-border focus-visible:ring-primary"
        />
      </div>

      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}

      <Button
        type="submit"
        disabled={loading || !email}
        className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
      >
        {loading ? "Sending…" : "Send login link"}
      </Button>

      <p className="text-xs text-center text-muted-foreground">
        No password needed — we&apos;ll email you a secure link.
      </p>
    </form>
  )
}
