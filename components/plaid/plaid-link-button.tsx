"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePlaidLink } from "react-plaid-link"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"

interface PlaidLinkButtonProps {
  onSuccess?: () => void
  /** When present, re-initializes Plaid Link to finish an OAuth flow. */
  oauthRedirectUri?: string
}

const LINK_TOKEN_STORAGE_KEY = "plaid_link_token"

export function PlaidLinkButton({ onSuccess, oauthRedirectUri }: PlaidLinkButtonProps) {
  const [linkToken, setLinkToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const hasOpenedRef = useRef(false)
  const queryClient = useQueryClient()

  // On mount, if returning from OAuth, pull the stored link token
  useEffect(() => {
    if (oauthRedirectUri) {
      const stored = window.localStorage.getItem(LINK_TOKEN_STORAGE_KEY)
      if (stored) setLinkToken(stored)
    }
  }, [oauthRedirectUri])

  const getLinkToken = useCallback(async () => {
    setLoading(true)
    const res = await fetch("/api/plaid/create-link-token", { method: "POST" })
    const data = await res.json()
    // Persist so OAuth re-entry can reuse the same token
    window.localStorage.setItem(LINK_TOKEN_STORAGE_KEY, data.link_token)
    setLinkToken(data.link_token)
    setLoading(false)
  }, [])

  const { open, ready } = usePlaidLink({
    token: linkToken,
    receivedRedirectUri: oauthRedirectUri,
    onSuccess: async (public_token, metadata) => {
      await fetch("/api/plaid/exchange-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          public_token,
          institution: metadata.institution,
        }),
      })
      window.localStorage.removeItem(LINK_TOKEN_STORAGE_KEY)
      setLinkToken(null)
      queryClient.invalidateQueries()
      onSuccess?.()
    },
    onExit: () => {
      window.localStorage.removeItem(LINK_TOKEN_STORAGE_KEY)
      setLinkToken(null)
    },
  })

  const handleClick = useCallback(async () => {
    if (!linkToken) {
      await getLinkToken()
    }
  }, [linkToken, getLinkToken])

  // Auto-open when token is ready (including OAuth re-entry).
  // Guard against re-opening after onSuccess/onExit — the `open` reference
  // changes as Plaid Link updates its internal state, which would otherwise
  // re-trigger this effect and reopen the modal.
  useEffect(() => {
    if (!linkToken) {
      hasOpenedRef.current = false
      return
    }
    if (ready && !hasOpenedRef.current) {
      hasOpenedRef.current = true
      open()
    }
  }, [linkToken, ready, open])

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
