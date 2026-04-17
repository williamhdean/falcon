'use client'

import { useState, useRef, useMemo } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Rocket, Copy, Check, History, RotateCcw, PencilLine,
  ChevronDown, ChevronUp, GitPullRequest, Pin, X, AlertTriangle, Sparkles, ExternalLink,
} from 'lucide-react'
import Link from 'next/link'
import { GoalAssistant } from '@/components/goal-assistant'

const RUNTIMES = ['claude_code', 'open_code'] as const

const CLAUDE_MODELS = [
  { value: 'opus',   label: 'Claude Opus' },
  { value: 'sonnet', label: 'Claude Sonnet' },
  { value: 'haiku',  label: 'Claude Haiku' },
] as const

const ZAI_MODELS = [
  { value: 'zai-coding-plan/glm-5.1',    label: 'GLM-5.1 (Flagship)' },
  { value: 'zai-coding-plan/glm-5-turbo', label: 'GLM-5 Turbo' },
] as const

type Runtime = typeof RUNTIMES[number]
type Model = string

interface FormState {
  repo: string
  goal: string
  context: string
  issueNumber: string
  runtime: Runtime
  modelPlanning: Model
  modelDefault: Model
  modelCoder: Model
  enableReplanning: boolean
  enableGithubPr: boolean
  enableIntegrationTests: boolean
  useAuth: boolean
}

interface HistoryEntry {
  id: string
  repo: string
  goal: string
  additionalContext: string | null
  issueNumber: number | null
  issueTitle: string | null
  runtime: string
  modelPlanning: string
  modelDefault: string
  modelCoder: string
  enableReplanning: number
  enableGithubPr: number
  enableIntegrationTests: number
  status: string
  launchedAt: number
  launchedByName: string | null
  prUrl: string | null
}

const STATUS_DOT: Record<string, string> = {
  COMPLETED: 'text-green-400',
  FAILED:    'text-red-400',
  CANCELLED: 'text-muted-foreground',
  RUNNING:   'text-gold',
  PENDING:   'text-muted-foreground',
}

const fetcher = (url: string) => fetch(url).then(r => r.json())

const DEFAULT_FORM: FormState = {
  repo: '',
  goal: '',
  context: '',
  issueNumber: '',
  runtime: 'claude_code',
  modelPlanning: 'opus',
  modelDefault: 'sonnet',
  modelCoder: 'sonnet',
  enableReplanning: true,
  enableGithubPr: true,
  enableIntegrationTests: false,
  useAuth: false,
}

export function OpLauncher() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [issueTitlesFromUrl] = useState<string[]>(() => {
    const raw = searchParams.get('issueTitles')
    if (!raw) return []
    try { return JSON.parse(raw) } catch { return [] }
  })

  const [form, setForm] = useState<FormState>(() => {
    const fromUrl = searchParams.get('repo')
    const storedPin = typeof window !== 'undefined' ? localStorage.getItem('falcon:pinnedRepo') : null
    const repo = fromUrl ?? (storedPin ? `no-limitz/${storedPin}` : '')
    return {
      ...DEFAULT_FORM,
      repo,
      goal: searchParams.get('title') ?? '',
      context: searchParams.get('body') ?? '',
      issueNumber: searchParams.get('issue') ?? '',
    }
  })

  const [launching, setLaunching] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [goalAssistOpen, setGoalAssistOpen] = useState(false)
  const [relaunchingId, setRelaunchingId] = useState<string | null>(null)
  const [repoInputOpen, setRepoInputOpen] = useState(false)
  const repoInputRef = useRef<HTMLInputElement>(null)

  const [pinnedRepo, setPinnedRepo] = useState<string | null>(() => {
    const fromUrl = searchParams.get('repo')
    if (fromUrl) return fromUrl.replace(/^[^/]+\//, '')
    if (typeof window !== 'undefined') return localStorage.getItem('falcon:pinnedRepo')
    return null
  })
  const [repoSelect, setRepoSelect] = useState(pinnedRepo ?? '')

  const { data: history, mutate: mutateHistory } = useSWR<HistoryEntry[]>('/api/ops/history', fetcher)
  const { data: health } = useSWR<{ status: string; balance: number | null; error: string | null }>(
    '/api/health', fetcher, { refreshInterval: 5 * 60 * 1000 }
  )
  const { data: orgRepos } = useSWR<{ name: string; description: string | null }[]>('/api/github/repos', fetcher)
  const { data: repoIssues } = useSWR<{ number: number; title: string; body: string | null }[]>(
    pinnedRepo ? `/api/github/repos/${pinnedRepo}/issues` : null, fetcher
  )
  const { data: repoAnalysisData } = useSWR<{ analysis: { content: string; summary: string | null } | null }>(
    pinnedRepo ? `/api/github/repos/${pinnedRepo}/analyze` : null, fetcher
  )
  const repoAnalysis = repoAnalysisData?.analysis ?? null

  const endpoint = `http://agentfield.nolimitz.io/api/v1/execute/async/falcon-swe-planner.build`

  const input = {
    goal: form.goal,
    repo_url: form.repo ? `https://github.com/${form.repo}` : undefined,
    additional_context: form.context || undefined,
    config: {
      runtime: form.runtime,
      models: { default: form.modelDefault, coder: form.modelCoder },
      enable_replanning: form.enableReplanning,
      enable_github_pr: form.enableGithubPr,
      enable_integration_testing: form.enableIntegrationTests,
    },
  }

  const payload = { input }
  const authHeader = form.useAuth ? `  -H "Authorization: Bearer $AGENTFIELD_API_KEY" \\\n` : ''
  const curlCommand = `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
${authHeader}  -d '${JSON.stringify(payload, null, 2).replace(/'/g, "'\\''")}'`

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function loadFromHistory(entry: HistoryEntry) {
    setForm({
      repo: entry.repo,
      goal: entry.goal,
      context: entry.additionalContext ?? '',
      issueNumber: entry.issueNumber ? String(entry.issueNumber) : '',
      runtime: (entry.runtime as Runtime) ?? 'claude_code',
      modelPlanning: entry.modelPlanning ?? 'opus',
      modelDefault: entry.modelDefault ?? 'sonnet',
      modelCoder: entry.modelCoder ?? 'sonnet',
      enableReplanning: entry.enableReplanning !== 0,
      enableGithubPr: entry.enableGithubPr !== 0,
      enableIntegrationTests: entry.enableIntegrationTests !== 0,
      useAuth: false,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function pinRepo(name: string) {
    setPinnedRepo(name)
    setRepoSelect(name)
    localStorage.setItem('falcon:pinnedRepo', name)
    set('repo', `no-limitz/${name}`)
    set('issueNumber', '')
    set('goal', '')
    set('context', '')
  }

  function unpinRepo() {
    setPinnedRepo(null)
    setRepoSelect('')
    localStorage.removeItem('falcon:pinnedRepo')
    set('repo', '')
    set('issueNumber', '')
  }

  function selectIssue(issueNumber: string) {
    if (!issueNumber) { set('issueNumber', ''); return }
    const issue = repoIssues?.find(i => String(i.number) === issueNumber)
    if (!issue) return
    set('issueNumber', String(issue.number))
    set('goal', issue.title)
    set('context', issue.body ?? '')
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(curlCommand)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleLaunch() {
    if (!form.goal || !form.repo) { setError('Repository and goal are required.'); return }
    setError(null)
    setLaunching(true)
    try {
      const res = await fetch('/api/ops/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form, payload,
          modelPlanning: form.modelPlanning,
          enableReplanning: form.enableReplanning,
          enableGithubPr: form.enableGithubPr,
          enableIntegrationTests: form.enableIntegrationTests,
          issueTitles: issueTitlesFromUrl.length > 0 ? issueTitlesFromUrl : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Launch failed')
      mutateHistory()
      router.push(`/ops/${data.executionId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Launch failed')
    } finally {
      setLaunching(false)
    }
  }

  async function relaunch(entry: HistoryEntry) {
    setRelaunchingId(entry.id)
    try {
      const entryInput = {
        goal: entry.goal,
        repo_url: `https://github.com/${entry.repo}`,
        additional_context: entry.additionalContext || undefined,
        config: {
          runtime: entry.runtime,
          models: { default: entry.modelDefault, coder: entry.modelCoder },
          enable_replanning: entry.enableReplanning !== 0,
          enable_github_pr: entry.enableGithubPr !== 0,
          enable_integration_testing: entry.enableIntegrationTests !== 0,
        },
      }
      const res = await fetch('/api/ops/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: entry.repo, goal: entry.goal, context: entry.additionalContext,
          issueNumber: entry.issueNumber, issueTitle: entry.issueTitle, useAuth: false,
          payload: { input: entryInput },
          modelPlanning: entry.modelPlanning ?? 'opus',
          enableReplanning: entry.enableReplanning !== 0,
          enableGithubPr: entry.enableGithubPr !== 0,
          enableIntegrationTests: entry.enableIntegrationTests !== 0,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Launch failed')
      mutateHistory()
      router.push(`/ops/${data.executionId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Relaunch failed')
    } finally {
      setRelaunchingId(null)
    }
  }

  const modelOpts = form.runtime === 'open_code' ? ZAI_MODELS : CLAUDE_MODELS

  const filteredRepos = useMemo(() => {
    if (!orgRepos) return []
    const q = repoSelect.toLowerCase().trim()
    if (!q) return orgRepos
    return orgRepos.filter(r => r.name.toLowerCase().includes(q))
  }, [orgRepos, repoSelect])

  return (
    <>
      <div className="flex h-14 items-center border-b border-border px-6 bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div>
          <h1 className="text-sm font-semibold tracking-wide">Op Launcher</h1>
          <p className="text-xs text-muted-foreground">Configure and deploy a SWE-AF operation</p>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-5 items-start">

          {/* ── Left column ── */}
          <div className="space-y-5">

            {/* Repo Pin Selector */}
            <Card>
              <CardContent className="py-3 px-4">
                {pinnedRepo ? (
                  <div className="flex items-center gap-3">
                    <Pin className="h-3.5 w-3.5 text-gold shrink-0" />
                    <span className="text-sm font-mono text-foreground flex-1">no-limitz/{pinnedRepo}</span>
                    {repoAnalysis && (
                      <span className="text-[0.65rem] px-1.5 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-500/20">
                        ✓ analyzed
                      </span>
                    )}
                    <button onClick={unpinRepo} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
                      <X className="h-3.5 w-3.5" /> Unpin
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Pin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <div className="relative flex-1">
                      <input
                        ref={repoInputRef}
                        type="text"
                        placeholder="Type to search repositories…"
                        value={repoSelect}
                        onChange={(e) => { setRepoSelect(e.target.value); setRepoInputOpen(true) }}
                        onFocus={() => setRepoInputOpen(true)}
                        onBlur={() => setTimeout(() => setRepoInputOpen(false), 150)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && filteredRepos.length > 0) pinRepo(filteredRepos[0].name)
                          if (e.key === 'Escape') setRepoInputOpen(false)
                        }}
                        className="input-base"
                      />
                      {repoInputOpen && filteredRepos.length > 0 && (() => {
                        const rect = repoInputRef.current?.getBoundingClientRect()
                        if (!rect) return null
                        return (
                          <ul
                            style={{ position: 'fixed', top: rect.bottom + 4, left: rect.left, width: rect.width, zIndex: 50 }}
                            className="max-h-64 overflow-y-auto rounded-md border border-border bg-card shadow-xl"
                          >
                            {filteredRepos.map(r => (
                              <li key={r.name}>
                                <button
                                  type="button"
                                  onMouseDown={() => pinRepo(r.name)}
                                  className="w-full text-left px-3 py-2 text-sm hover:bg-gold/10 hover:text-gold transition-colors flex items-baseline gap-2"
                                >
                                  <span className="font-mono shrink-0">{r.name}</span>
                                  {r.description && (
                                    <span className="text-xs text-muted-foreground truncate">{r.description}</span>
                                  )}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )
                      })()}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Launch History */}
            <Card>
              <CardHeader className="pb-2 pt-3">
                <button className="flex items-center justify-between w-full" onClick={() => setHistoryOpen(o => !o)}>
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                    <History className="h-3.5 w-3.5" />
                    Launch History
                    {history && (
                      <span className="text-xs font-normal normal-case tracking-normal text-muted-foreground/60">· {history.length}</span>
                    )}
                  </CardTitle>
                  {historyOpen ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
                </button>
              </CardHeader>
              {historyOpen && (
                <CardContent className="px-4 pb-4">
                  {!history && <p className="text-xs text-muted-foreground italic">Loading...</p>}
                  {history?.length === 0 && <p className="text-xs text-muted-foreground italic">No previous launches.</p>}
                  {history && history.length > 0 && (
                    <div className="space-y-2">
                      {history.map((entry) => (
                        <div key={entry.id} className="flex items-start gap-3 rounded-md border border-border/40 px-3 py-2.5 hover:bg-muted/20 transition-colors group min-w-0">
                          <span className={`mt-0.5 shrink-0 text-base leading-none ${STATUS_DOT[entry.status] ?? 'text-muted-foreground'}`}>●</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-foreground break-words">{entry.goal}</p>
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className="text-xs text-muted-foreground font-mono break-all">{entry.repo}</span>
                              {entry.issueNumber && <span className="text-xs text-muted-foreground">#{entry.issueNumber}</span>}
                              <span className="text-xs text-muted-foreground">{entry.runtime}</span>
                              <span className="text-xs text-muted-foreground">{entry.modelCoder}</span>
                              <span className="text-xs text-muted-foreground/50">{formatAge(entry.launchedAt)}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                            {entry.prUrl && (
                              <a href={entry.prUrl} target="_blank" rel="noopener noreferrer" title="View PR" className="p-1.5 rounded text-muted-foreground hover:text-gold transition-colors">
                                <GitPullRequest className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button title="Load into form" onClick={() => loadFromHistory(entry)} className="p-1.5 rounded text-muted-foreground hover:text-foreground transition-colors">
                              <PencilLine className="h-3.5 w-3.5" />
                            </button>
                            <button title="Relaunch" onClick={() => relaunch(entry)} disabled={relaunchingId === entry.id} className="p-1.5 rounded text-muted-foreground hover:text-gold transition-colors disabled:opacity-50">
                              <RotateCcw className={`h-3.5 w-3.5 ${relaunchingId === entry.id ? 'animate-spin' : ''}`} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              )}
            </Card>

            {/* Mission Details */}
            {form.issueNumber && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className="text-gold border-gold/40">Issue #{form.issueNumber}</Badge>
                <span>pre-filled from issue browser</span>
              </div>
            )}

            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                    Mission Planner
                  </CardTitle>
                  {pinnedRepo && (
                    <Link
                      href={`/repos/${pinnedRepo}/issues`}
                      className="flex items-center gap-1.5 text-xs text-gold/70 hover:text-gold transition-colors"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Browse Issues
                    </Link>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {pinnedRepo ? (
                  <Field label="Issue (optional)">
                    <select value={form.issueNumber} onChange={(e) => selectIssue(e.target.value)} className="input-base">
                      <option value="">— no issue —</option>
                      {repoIssues?.map(i => (
                        <option key={i.number} value={String(i.number)}>#{i.number} · {i.title}</option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <Field label="Repository">
                    <input
                      type="text"
                      placeholder="no-limitz/my-repo"
                      value={form.repo}
                      onChange={(e) => set('repo', e.target.value)}
                      className="input-base"
                    />
                  </Field>
                )}

                <Field label="Goal">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Describe the feature or fix..."
                      value={form.goal}
                      onChange={(e) => set('goal', e.target.value)}
                      className="input-base flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => setGoalAssistOpen((o) => !o)}
                      title="AI Goal Assistant"
                      className={`shrink-0 p-2 rounded-lg border transition-colors ${
                        goalAssistOpen
                          ? 'bg-gold/20 border-gold/50 text-gold'
                          : 'bg-muted/30 border-border text-muted-foreground hover:text-gold hover:border-gold/40 hover:bg-gold/10'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Field>

                <Field label="Additional Context">
                  <textarea
                    placeholder="Issue body, acceptance criteria, any extra context..."
                    value={form.context}
                    onChange={(e) => set('context', e.target.value)}
                    rows={5}
                    className="input-base resize-none"
                  />
                </Field>
              </CardContent>
            </Card>

            {/* Generated cURL */}
            <Card className="border-border/60">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Generated cURL</CardTitle>
                  <button onClick={handleCopy} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
                    {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                <pre className="text-xs font-mono text-muted-foreground bg-muted/40 rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">
                  {curlCommand}
                </pre>
              </CardContent>
            </Card>

            {/* Health warning */}
            {health && health.status !== 'ok' && (
              <div className={`flex items-start gap-2.5 rounded border px-4 py-3 text-sm ${
                health.status === 'error'
                  ? 'border-red-500/40 bg-red-500/10 text-red-300'
                  : 'border-yellow-500/40 bg-yellow-500/10 text-yellow-300'
              }`}>
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{health.status === 'error' ? 'Anthropic API unavailable' : 'Anthropic balance low'}</p>
                  <p className="text-xs mt-0.5 opacity-80">
                    {health.error ?? (health.balance != null ? `$${health.balance.toFixed(2)} remaining — executions may fail` : 'Balance below $5 — executions may fail')}
                  </p>
                </div>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>

          {/* ── Right column: Operation Parameters ── */}
          <div className="space-y-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                  Operation Parameters
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Field label="Runtime">
                  <select
                    value={form.runtime}
                    onChange={(e) => {
                      const rt = e.target.value as Runtime
                      const isZai = rt === 'open_code'
                      setForm(f => ({
                        ...f,
                        runtime: rt,
                        modelPlanning: isZai ? 'zai-coding-plan/glm-5.1' : 'opus',
                        modelDefault:  isZai ? 'zai-coding-plan/glm-5.1' : 'sonnet',
                        modelCoder:    isZai ? 'zai-coding-plan/glm-5-turbo' : 'sonnet',
                      }))
                    }}
                    className="input-base"
                  >
                    {RUNTIMES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </Field>

                <Field label="Planning Model">
                  <select value={form.modelPlanning} onChange={(e) => set('modelPlanning', e.target.value)} className="input-base">
                    {modelOpts.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </Field>

                <Field label="Default Model">
                  <select value={form.modelDefault} onChange={(e) => set('modelDefault', e.target.value)} className="input-base">
                    {modelOpts.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </Field>

                <Field label="Coder Model">
                  <select value={form.modelCoder} onChange={(e) => set('modelCoder', e.target.value)} className="input-base">
                    {modelOpts.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </Field>

                <div className="pt-1 space-y-3 border-t border-border/40">
                  <Toggle label="Replanning"        checked={form.enableReplanning}       onChange={(v) => set('enableReplanning', v)} />
                  <Toggle label="GitHub PR"          checked={form.enableGithubPr}         onChange={(v) => set('enableGithubPr', v)} />
                  <Toggle label="Integration Tests"  checked={form.enableIntegrationTests} onChange={(v) => set('enableIntegrationTests', v)} />
                  <Toggle label="Auth Header"        checked={form.useAuth}                onChange={(v) => set('useAuth', v)} />
                </div>
              </CardContent>
            </Card>

            {/* Launch actions */}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-col gap-2">
              <button
                onClick={handleLaunch}
                disabled={launching || !form.goal || !form.repo}
                className="flex items-center justify-center gap-2 w-full px-5 py-2.5 rounded text-sm font-semibold bg-gold text-background hover:bg-gold/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Rocket className="h-4 w-4" />
                {launching ? 'Launching...' : 'Launch Operation'}
              </button>
              <button onClick={handleCopy} className="flex items-center justify-center gap-2 w-full px-4 py-2 rounded text-sm border border-border text-muted-foreground hover:text-foreground hover:border-border/80 transition-colors">
                {copied ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy cURL'}
              </button>
            </div>
          </div>

        </div>
      </div>

      <style jsx>{`
        .input-base {
          width: 100%;
          background: oklch(0.22 0.02 248);
          border: 1px solid oklch(1 0 0 / 10%);
          border-radius: 0.375rem;
          padding: 0.375rem 0.625rem;
          font-size: 0.875rem;
          color: inherit;
          outline: none;
          transition: border-color 0.15s;
        }
        .input-base:focus {
          border-color: oklch(0.78 0.17 85 / 60%);
        }
        select.input-base option {
          background: oklch(0.17 0.018 248);
        }
      `}</style>

      {goalAssistOpen && (
        <div className="fixed top-0 right-0 h-full w-80 z-40 shadow-2xl flex flex-col">
          <GoalAssistant
            repo={form.repo}
            currentGoal={form.goal}
            currentContext={form.context}
            issues={repoIssues?.map(i => ({ number: i.number, title: i.title, body: i.body ?? null })) ?? undefined}
            repoAnalysis={repoAnalysis?.content ?? undefined}
            onApply={(goal, ctx) => { set('goal', goal); if (ctx) set('context', ctx) }}
            onClose={() => setGoalAssistOpen(false)}
          />
        </div>
      )}
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</label>
      {children}
    </div>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none">
      <div onClick={() => onChange(!checked)} className={`relative w-8 h-4 rounded-full transition-colors ${checked ? 'bg-gold' : 'bg-muted'}`}>
        <div className={`absolute top-0.5 h-3 w-3 rounded-full bg-background transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </div>
      <span className="text-xs text-muted-foreground">{label}</span>
    </label>
  )
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return `${Math.floor(diff / 86400000)}d ago`
}
