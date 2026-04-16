'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  GitFork,
  Rocket,
  Activity,
  GitPullRequest,
  RotateCcw,
  Settings,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/', label: 'Mission HQ', icon: LayoutDashboard },
  { href: '/repos', label: 'Fleet Registry', icon: GitFork },
  { href: '/launch', label: 'Op Launcher', icon: Rocket },
  { href: '/ops', label: 'Mission Control', icon: Activity },
  { href: '/prs', label: 'Landing Zone', icon: GitPullRequest },
  { href: '/checkpoints', label: 'Recovery Bay', icon: RotateCcw },
  { href: '/settings', label: 'Settings', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="flex h-screen w-56 flex-col border-r border-border bg-sidebar">
      {/* Brand */}
      <div className="flex flex-col gap-0.5 px-4 py-5 border-b border-border">
        <div className="flex items-center gap-2">
          {/* Falcon insignia — stylized F16 */}
          <div className="flex h-8 w-8 items-center justify-center rounded bg-gold text-[0.65rem] font-black text-background leading-none">
            F16
          </div>
          <span className="text-lg font-bold tracking-wider text-foreground">FALCON</span>
        </div>
        <p className="text-[0.65rem] text-gold-muted tracking-[0.15em] uppercase pl-10">
          Engineered to Fly
        </p>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-0.5 p-2 flex-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 rounded px-3 py-2 text-sm transition-colors',
                active
                  ? 'bg-sidebar-accent text-gold font-medium'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-foreground'
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active && 'text-gold')} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Squadron footer */}
      <div className="px-4 py-3 border-t border-border">
        <p className="text-[0.6rem] text-muted-foreground tracking-widest uppercase">
          Squadron 16 · TAMU · 1993
        </p>
      </div>
    </aside>
  )
}
