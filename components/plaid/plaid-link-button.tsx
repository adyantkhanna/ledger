"use client"

import { useCallback, useState } from "react"
import { usePlaidLink } from "react-plaid-link"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useQueryClient } from "@tanstack/react-query"

interface PlaidLinkButtonProps {
  onSuccess?: () => void
}

export function PlaidLinkButton({ onSuccess }: PlaidLinkButtonProps) {
  const [linkToken, setLinkToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const queryClient = useQueryClient()

  const getLinkToken = useCallback(async () => {
    setLoading(true)
    const res = await fetch("/api/plaid/create-link-token", { method: "POST" })
    const data = await res.json()
    setLinkToken(data.link_token)
    setLoading(false)
  }, [])

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (public_token, metadata) => {
      await fetch("/api/plaid/exchange-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          public_token,
          institution: metadata.institution,
        }),
      })
      // Invalidate all data caches so new transactions appear
      queryClient.invalidateQueries()
      onSuccess?.()
    },
  })

  const handleClick = useCallback(async () => {
    if (!linkToken) {
      await getLinkToken()
    }
  }, [linkToken, getLinkToken])

  // Auto-open when token is ready
  if (linkToken && ready) {
    open()
  }

  return (
    <Button
      onClick={handleClick}
      disabled={loading}
      size="sm"
      className="gap-2"
    >
      <Plus size={14} />
      {loading ? "Loading…" : "Connect account"}
    </Button>
  )
}
