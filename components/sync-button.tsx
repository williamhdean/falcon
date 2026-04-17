'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

export function SyncButton({ syncUrl, syncedAt }: { syncUrl: string; syncedAt: number }) {
  const [syncing, setSyncing] = useState(false)
  const router = useRouter()

  async function sync() {
    setSyncing(true)
    await fetch(syncUrl, { method: 'POST' })
    router.refresh()
    setSyncing(false)
  }

  return (
    <button
      onClick={sync}
      disabled={syncing}
      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
      title="Sync from GitHub"
    >
      <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
      {syncing ? 'Syncing…' : `synced ${formatAge(syncedAt)}`}
    </button>
  )
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 10000) return 'just now'
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  return `${Math.floor(diff / 3600000)}h ago`
}
