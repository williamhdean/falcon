'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { OpCard } from './op-card'
import type { executions } from '@/lib/db/schema'

export function CompletedSection({ ops }: { ops: (typeof executions.$inferSelect)[] }) {
  const [open, setOpen] = useState(false)

  return (
    <section>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3 hover:text-foreground transition-colors"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        Completed · {ops.length}
      </button>
      {open && (
        <div className="space-y-2">
          {ops.map((op) => <OpCard key={op.id} op={op} />)}
        </div>
      )}
    </section>
  )
}
