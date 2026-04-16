import { SignUp } from '@clerk/nextjs'

export default function SignUpPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-6">
      <div className="flex flex-col items-center gap-1">
        <div className="flex h-12 w-12 items-center justify-center rounded bg-gold text-background font-black text-sm">
          F16
        </div>
        <h1 className="text-2xl font-bold tracking-widest text-foreground">FALCON</h1>
        <p className="text-xs text-gold-muted tracking-[0.2em] uppercase">Engineered to Fly</p>
      </div>
      <SignUp />
      <p className="text-xs text-muted-foreground">Squadron 16 · Texas A&M Corps of Cadets · 1993</p>
    </div>
  )
}
