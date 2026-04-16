import { Topbar } from '@/components/nav/topbar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CheckCircle2, XCircle } from 'lucide-react'

function redact(value: string | undefined): string {
  if (!value) return '—'
  if (value.length <= 8) return '••••••••'
  return value.slice(0, 4) + '••••••••' + value.slice(-4)
}

function isSet(value: string | undefined): boolean {
  return !!value && value !== 'replace_me'
}

export default function SettingsPage() {
  const config = {
    'AgentField Server': process.env.AGENTFIELD_SERVER_URL,
    'AgentField API Key': process.env.AGENTFIELD_API_KEY,
    'GitHub Org': process.env.GITHUB_ORG,
    'GitHub Token': process.env.GITHUB_TOKEN,
    'Database URL': process.env.DATABASE_URL,
    'Clerk Publishable Key': process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    'SendGrid API Key': process.env.SENDGRID_API_KEY,
    'Notification Emails': process.env.NOTIFICATION_EMAILS,
  }

  return (
    <>
      <Topbar title="Settings" description="Environment configuration" />
      <div className="p-6 max-w-2xl space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {Object.entries(config).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 text-sm py-1 border-b border-border/40 last:border-0">
                <span className="text-muted-foreground">{label}</span>
                <div className="flex items-center gap-2">
                  {isSet(value) ? (
                    <CheckCircle2 className="h-3.5 w-3.5 status-completed shrink-0" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 status-failed shrink-0" />
                  )}
                  <span className="font-mono text-xs text-foreground">
                    {label.includes('Key') || label.includes('Token') || label.includes('Secret')
                      ? redact(value)
                      : (value ?? '—')}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              To Update Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>Edit <code className="font-mono text-xs bg-muted rounded px-1">.env.local</code> and restart the dev server, or update environment variables in your deployment platform.</p>
            <p>See <code className="font-mono text-xs bg-muted rounded px-1">.env.example</code> for all available variables.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              User Management
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Add or manage users at <a href="https://dashboard.clerk.com" target="_blank" rel="noopener noreferrer" className="text-gold hover:underline">dashboard.clerk.com</a> → your application → Users.</p>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
