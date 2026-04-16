'use client'

import { useState } from 'react'
import { Check, Loader2 } from 'lucide-react'

export function PRActions({ repo, pullNumber, prUrl }: {
  repo: string
  pullNumber: number
  prUrl: string
}) {
  const [approving, setApproving] = useState(false)
  const [approved, setApproved] = useState(false)
  const [error, setError] = useState('')

  async function handleApprove() {
    setApproving(true)
    setError('')
    try {
      const res = await fetch('/api/github/prs/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo, pullNumber }),
      })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Approve failed')
      }
      setApproved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setApproving(false)
    }
  }

  if (approved) {
    return (
      <span className="flex items-center gap-1 text-xs text-green-400">
        <Check className="h-3.5 w-3.5" /> Approved
      </span>
    )
  }

  return (
    <div className="flex items-center gap-1">
      <button
        onClick={handleApprove}
        disabled={approving}
        title={error || 'Approve this PR'}
        className="flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium border border-green-500/30 text-green-400 hover:bg-green-500/10 transition-colors disabled:opacity-50"
      >
        {approving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
        Approve
      </button>
      {error && <span className="text-[0.6rem] text-red-400 max-w-[100px] truncate" title={error}>{error}</span>}
    </div>
  )
}
