'use client'

import useSWR from 'swr'
import { OpCard } from './op-card'
import type { executions } from '@/lib/db/schema'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export function ActiveOpsSection({ initial }: { initial: (typeof executions.$inferSelect)[] }) {
  const { data } = useSWR<(typeof executions.$inferSelect)[]>('/api/ops/active', fetcher, {
    fallbackData: initial,
    refreshInterval: 8000,
  })

  const ops = data ?? initial

  if (ops.length === 0) return null

  return (
    <section>
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
        Active · {ops.length}
      </h2>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {ops.map((op) => <OpCard key={op.id} op={op} compact />)}
      </div>
    </section>
  )
}
