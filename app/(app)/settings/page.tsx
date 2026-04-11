"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { PlaidLinkButton } from "@/components/plaid/plaid-link-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DEFAULT_CATEGORIES } from "@/lib/categories"
import { Trash2, Plus, Bell, BellOff, LogOut, RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"

export default function SettingsPage() {
  const supabase = createClient()
  const router = useRouter()
  const queryClient = useQueryClient()

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push("/login")
  }

  return (
    <div className="p-4 space-y-6 max-w-2xl mx-auto">
      <h1 className="text-sm font-medium text-muted-foreground uppercase tracking-wider pt-2">
        Settings
      </h1>

      <ConnectedAccountsSection />
      <CategoriesSection />
      <NotificationsSection />

      <div className="pt-4 border-t border-border">
        <Button
          variant="ghost"
          onClick={handleSignOut}
          className="gap-2 text-muted-foreground hover:text-destructive w-full justify-start"
        >
          <LogOut size={14} />
          Sign out
        </Button>
      </div>
    </div>
  )
}

function ConnectedAccountsSection() {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const [syncing, setSyncing] = useState<string | null>(null)

  type PlaidItemWithAccounts = import("@/lib/supabase/types").PlaidItem & { accounts: import("@/lib/supabase/types").Account[] }

  const { data: plaidItems = [] } = useQuery<PlaidItemWithAccounts[]>({
    queryKey: ["plaid-items"],
    queryFn: async () => {
      const { data } = await supabase
        .from("plaid_items")
        .select("*, accounts(id, name, type, subtype, mask, is_active)")
        .order("created_at", { ascending: false })
      return (data ?? []) as PlaidItemWithAccounts[]
    },
  })

  async function handleRemove(itemId: string) {
    await supabase.from("plaid_items").delete().eq("id", itemId)
    queryClient.invalidateQueries({ queryKey: ["plaid-items"] })
    queryClient.invalidateQueries({ queryKey: ["transactions"] })
  }

  async function handleSync(itemId: string) {
    setSyncing(itemId)
    const item = plaidItems.find((i: any) => i.id === itemId)
    if (item) {
      await fetch("/api/plaid/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: item.item_id }),
      })
      queryClient.invalidateQueries({ queryKey: ["plaid-items"] })
      queryClient.invalidateQueries({ queryKey: ["transactions"] })
    }
    setSyncing(null)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Connected accounts
        </h2>
        <PlaidLinkButton onSuccess={() => queryClient.invalidateQueries({ queryKey: ["plaid-items"] })} />
      </div>

      {plaidItems.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center space-y-2">
          <p className="text-sm text-muted-foreground">No accounts connected</p>
          <p className="text-xs text-muted-foreground">Connect your bank accounts and credit cards to start tracking</p>
        </div>
      ) : (
        <div className="space-y-2">
          {plaidItems.map((item: any) => (
            <div key={item.id} className="rounded-lg border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {item.institution_name ?? "Connected institution"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.accounts?.length ?? 0} account{item.accounts?.length !== 1 ? "s" : ""}
                    {item.last_synced_at && ` · synced ${new Date(item.last_synced_at).toLocaleDateString()}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSync(item.id)}
                    disabled={syncing === item.id}
                    className="text-muted-foreground hover:text-foreground transition-colors p-1"
                    title="Sync now"
                  >
                    <RefreshCw size={14} className={syncing === item.id ? "animate-spin" : ""} />
                  </button>
                  <button
                    onClick={() => handleRemove(item.id)}
                    className="text-muted-foreground hover:text-destructive transition-colors p-1"
                    title="Remove"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {item.accounts && (
                <div className="divide-y divide-border/50">
                  {item.accounts.map((acct: any) => (
                    <div key={acct.id} className="flex items-center justify-between py-1.5">
                      <span className="text-xs text-muted-foreground">
                        {acct.name} {acct.mask ? `···${acct.mask}` : ""}
                      </span>
                      <span className="text-xs text-muted-foreground capitalize">
                        {acct.subtype ?? acct.type}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CategoriesSection() {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ name: "", icon: "📌", color: "#8b5cf6" })
  const [saving, setSaving] = useState(false)

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*").order("name")
      return data ?? []
    },
  })

  async function seedDefaults() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    for (const cat of DEFAULT_CATEGORIES) {
      await supabase.from("categories").upsert(
        { ...cat, user_id: user.id, is_default: true } as any,
        { onConflict: "user_id,name" }
      )
    }
    queryClient.invalidateQueries({ queryKey: ["categories"] })
  }

  async function handleAdd() {
    if (!form.name.trim()) return
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      await supabase.from("categories").insert({
        user_id: user.id,
        name: form.name.trim(),
        icon: form.icon,
        color: form.color,
      })
      queryClient.invalidateQueries({ queryKey: ["categories"] })
    }
    setShowAdd(false)
    setForm({ name: "", icon: "📌", color: "#8b5cf6" })
    setSaving(false)
  }

  async function handleDelete(id: string) {
    await supabase.from("categories").delete().eq("id", id)
    queryClient.invalidateQueries({ queryKey: ["categories"] })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Categories
        </h2>
        <div className="flex items-center gap-2">
          {categories.length === 0 && (
            <button
              onClick={seedDefaults}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Add defaults
            </button>
          )}
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <Plus size={12} /> Add
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-hidden divide-y divide-border/50">
        {categories.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            No categories yet.{" "}
            <button onClick={seedDefaults} className="text-primary underline-offset-4 hover:underline">
              Add defaults
            </button>
          </div>
        ) : (
          categories.map((cat: any) => (
            <div key={cat.id} className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
                  style={{ backgroundColor: `${cat.color}22` }}
                >
                  {cat.icon}
                </div>
                <span className="text-sm text-foreground">{cat.name}</span>
              </div>
              <button
                onClick={() => handleDelete(cat.id)}
                className="text-muted-foreground hover:text-destructive transition-colors p-1"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))
        )}
      </div>

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm">Add category</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Name</Label>
              <Input
                placeholder="e.g. Coffee"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="bg-background border-border"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Icon</Label>
                <Input
                  placeholder="☕"
                  value={form.icon}
                  onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                  className="bg-background border-border text-center text-lg"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Color</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                    className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <Input
                    value={form.color}
                    onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                    className="bg-background border-border text-xs flex-1"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="ghost" className="flex-1" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button
                onClick={handleAdd}
                disabled={saving || !form.name.trim()}
                className="flex-1 bg-primary hover:bg-primary/90 text-white"
              >
                {saving ? "Adding…" : "Add"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function NotificationsSection() {
  const [subscribed, setSubscribed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [unsupported, setUnsupported] = useState(false)

  async function handleToggle() {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setUnsupported(true)
      return
    }

    setLoading(true)

    if (subscribed) {
      // Unsubscribe
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await sub.unsubscribe()
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        })
      }
      setSubscribed(false)
    } else {
      // Request permission + subscribe
      const permission = await Notification.requestPermission()
      if (permission !== "granted") { setLoading(false); return }

      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      })

      const key = sub.getKey("p256dh")
      const auth = sub.getKey("auth")

      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          p256dh: key ? btoa(String.fromCharCode(...new Uint8Array(key))) : "",
          auth: auth ? btoa(String.fromCharCode(...new Uint8Array(auth))) : "",
        }),
      })

      setSubscribed(true)
    }

    setLoading(false)
  }

  return (
    <div className="space-y-3">
      <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
        Notifications
      </h2>
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {subscribed ? <Bell size={16} className="text-primary" /> : <BellOff size={16} className="text-muted-foreground" />}
            <div>
              <p className="text-sm text-foreground">Budget alerts</p>
              <p className="text-xs text-muted-foreground">
                {unsupported
                  ? "Push notifications require Safari on iPhone (add to home screen)"
                  : subscribed
                  ? "You'll be notified at 80% and 100% of each budget"
                  : "Get notified when approaching budget limits"}
              </p>
            </div>
          </div>
          <button
            onClick={handleToggle}
            disabled={loading || unsupported}
            className={cn(
              "relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors disabled:opacity-50",
              subscribed ? "bg-primary" : "bg-muted"
            )}
          >
            <span
              className={cn(
                "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform",
                subscribed ? "translate-x-4" : "translate-x-0"
              )}
            />
          </button>
        </div>
      </div>
    </div>
  )
}
