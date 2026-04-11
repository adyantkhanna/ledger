"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { PlaidLinkButton } from "@/components/plaid/plaid-link-button"

export default function OAuthReturnPage() {
  const router = useRouter()
  const [redirectUri, setRedirectUri] = useState<string | null>(null)

  useEffect(() => {
    setRedirectUri(window.location.href)
  }, [])

  if (!redirectUri) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-muted-foreground">Finishing connection…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
      <p className="text-sm text-muted-foreground">Completing bank connection…</p>
      <PlaidLinkButton
        oauthRedirectUri={redirectUri}
        onSuccess={() => router.push("/settings")}
      />
    </div>
  )
}
