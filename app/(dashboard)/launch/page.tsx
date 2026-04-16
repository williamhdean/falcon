'use client'

import { Suspense } from 'react'
import { OpLauncher } from './op-launcher'

export default function LaunchPage() {
  return (
    <Suspense>
      <OpLauncher />
    </Suspense>
  )
}
