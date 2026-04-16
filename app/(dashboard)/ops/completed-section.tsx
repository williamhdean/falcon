'use client'

import { useState, useMemo } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { OpCard } from './op-card'
import type { executions } from '@/lib/db/schema'

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000

export function CompletedSection({ ops }: { ops: (typeof executions.$inferSelect)[] }) {
  const [open, setOpen] = useState(false)
  const [now] = useState(() => Date.now())

  const { recent, older } = useMemo(() => {
    return {
      recent: ops.filter(op => (now - op.updatedAt) < THREE_DAYS_MS),
      older: ops.filter(op => (now - op.updatedAt) >= THREE_DAYS_MS)
    }
  }, [ops, now])

  return (
    <>
      {recent.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
            Recently Completed · {recent.length}
          </h2>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {recent.map((op) => <OpCard key={op.id} op={op} compact completed />)}
          </div>
        </section>
      )}
      {older.length > 0 && (
        <section>
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3 hover:text-foreground transition-colors"
          >
            {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            Completed · {older.length}
          </button>
          {open && (
            <div className="space-y-2">
              {older.map((op) => <OpCard key={op.id} op={op} />)}
            </div>
          )}
        </section>
      )}
    </>
  )
}
