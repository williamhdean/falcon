import { UserButton } from '@clerk/nextjs'
import { currentUser } from '@clerk/nextjs/server'

interface TopbarProps {
  title: string
  description?: string
}

export async function Topbar({ title, description }: TopbarProps) {
  const user = await currentUser()

  return (
    <header className="flex h-14 items-center justify-between border-b border-border px-6 bg-background/80 backdrop-blur-sm sticky top-0 z-10">
      <div>
        <h1 className="text-sm font-semibold tracking-wide text-foreground">{title}</h1>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground hidden sm:block">
          {user?.firstName ?? user?.emailAddresses?.[0]?.emailAddress}
        </span>
        <UserButton />
      </div>
    </header>
  )
}
