'use client'

import React from 'react'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { useEffect, useRef, useState, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  GitPullRequest, CheckCircle2, XCircle, Clock,
  Radio, ChevronDown, ChevronUp,
  Pause, Play, Ban, RotateCcw, Loader2, ExternalLink,
} from 'lucide-react'
import { useRouter } from 'next/navigation'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Note {
  message: string
  tags: string[]
  timestamp: string
}

interface LogEntry {
  event_id: number
  seq: number
  agent_node_id: string
  reasoner_id: string
  level: 'debug' | 'info' | 'warning' | 'error'
  event_type: string
  message: string
  attributes?: Record<string, unknown>
  ts: string
}

interface AgentNode {
  id: string          // reasoner_id e.g. "run_git_init"
  label: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  dispatchedAt?: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const AGENT_LABELS: Record<string, string> = {
  build:                  'Build',
  plan:                   'Plan',
  run_git_init:           'Git Init',
  run_workspace_setup:    'Workspace',
  run_product_manager:    'Product Mgr',
  run_architect:          'Architect',
  run_tech_lead:          'Tech Lead',
  run_sprint_planner:     'Sprint Plan',
  run_issue_writer:       'Issue Writer',
  run_coder:              'Coder',
  run_qa:                 'QA',
  run_code_reviewer:      'Code Review',
  run_qa_synthesizer:     'QA Synth',
  run_retry_advisor:      'Retry Advisor',
  run_issue_advisor:      'Issue Advisor',
  run_replanner:          'Replanner',
  run_merger:             'Merger',
  run_integration_tester: 'Integration',
  run_workspace_cleanup:  'Cleanup',
  generate_fix_issues:    'Fix Issues',
  run_verifier:           'Verifier',
  run_repo_finalize:      'Finalize',
  run_github_pr:          'GitHub PR',
  resume_build:           'Resume',
  execute:                'Execute',
}

const TAG_COLORS: Record<string, string> = {
  build:      'bg-gold/20 text-gold',
  start:      'bg-gold/10 text-gold-muted',
  plan:       'bg-blue-500/20 text-blue-400',
  parallel:   'bg-purple-500/20 text-purple-400',
  git_init:   'bg-cyan-500/20 text-cyan-400',
  coding:     'bg-green-500/20 text-green-400',
  coder:      'bg-green-500/20 text-green-400',
  review:     'bg-indigo-500/20 text-indigo-400',
  verify:     'bg-orange-500/20 text-orange-400',
  merge:      'bg-teal-500/20 text-teal-400',
  pr:         'bg-pink-500/20 text-pink-400',
  error:      'bg-red-500/20 text-red-400',
  retry:      'bg-yellow-500/20 text-yellow-400',
  issue:      'bg-violet-500/20 text-violet-400',
}

const LEVEL_COLORS: Record<string, string> = {
  debug:   'text-muted-foreground',
  info:    'text-blue-400',
  warning: 'text-yellow-400',
  error:   'text-red-400',
}

const PIPELINE_STAGES = ['PENDING', 'PLANNING', 'EXECUTING', 'VERIFYING', 'COMPLETED']

const fetcher = (url: string) => fetch(url).then(r => r.json())

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function OpDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  // Core execution record (our DB) - fetch initially without refresh interval
  const { data: op, mutate: mutateOp } = useSWR(
    id ? `/api/ops/${id}` : null,
    fetcher,
    {
      refreshInterval: (data) =>
        ['COMPLETED', 'FAILED', 'CANCELLED'].includes(data?.status) ? 0 : 10000
    }
  )

  // Determine if operation is in terminal state (computed, not setState in effect)
  const isTerminal = useMemo(() =>
    ['COMPLETED', 'FAILED', 'CANCELLED'].includes(op?.status)
  , [op?.status])

  // Notes from AgentField — dedicated notes endpoint is more complete than details
  const { data: notesData } = useSWR(
    id ? `/api/ops/${id}/notes` : null,
    fetcher,
    { refreshInterval: isTerminal ? 0 : 4000 }
  )

  const status = op?.status ?? 'PENDING'
  const notes: Note[] = notesData?.notes ?? []

  // Derive the granular pipeline stage from notes tags so the timeline
  // advances live as SWE-AF emits progress — not just when our DB flips status.
  const pipelineStage = deriveStage(notes, status)
  const currentStageIdx = PIPELINE_STAGES.indexOf(pipelineStage)

  const cfg = STAGE_CFG[pipelineStage] ?? { label: pipelineStage, color: 'text-muted-foreground' }

  if (!op && !notesData) {
    return <div className="p-6 text-sm text-muted-foreground">Loading operation...</div>
  }

  return (
    <>
      {/* Header */}
      <div className="flex h-14 items-center border-b border-border px-6 bg-background/80 backdrop-blur-sm sticky top-0 z-10 gap-3">
        <span className={`flex items-center gap-1.5 text-sm font-medium ${cfg.color}`}>
          {status === 'FAILED'
            ? <XCircle className="h-3.5 w-3.5" />
            : pipelineStage === 'COMPLETED'
            ? <CheckCircle2 className="h-3.5 w-3.5" />
            : pipelineStage === 'PENDING'
            ? <Clock className="h-3.5 w-3.5" />
            : <Radio className="h-3.5 w-3.5 animate-pulse" />}
          {cfg.label}
        </span>
        <span className="text-muted-foreground">/</span>
        <h1 className="text-sm font-semibold text-foreground truncate flex-1">{op?.goal ?? id}</h1>
        <a
          href="https://agentfield.nolimitz.io/ui/dashboard"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5" /> AgentField
        </a>
        {op?.prUrl && (
          <a href={op.prUrl} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-gold hover:underline shrink-0">
            <GitPullRequest className="h-3.5 w-3.5" /> View PR
          </a>
        )}
      </div>

      <div className="p-5 space-y-4 max-w-5xl">
        {/* Mission summary */}
        {op && (
          <Card className={isTerminal && status !== 'COMPLETED' ? 'border-border/40' : status === 'COMPLETED' ? 'border-green-500/20 bg-green-500/5' : 'border-gold/30 bg-gold/5'}>
            <CardContent className="py-4 px-5">
              <div className="flex items-start gap-4">
                <div className="mt-0.5 shrink-0">
                  {status === 'COMPLETED'
                    ? <CheckCircle2 className="h-4 w-4 text-green-400" />
                    : status === 'FAILED' || status === 'CANCELLED'
                    ? <XCircle className="h-4 w-4 text-muted-foreground" />
                    : <Radio className="h-4 w-4 text-gold animate-pulse" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-mono font-semibold text-gold mb-1">{op.repo}</p>
                  <p className="text-lg font-semibold text-foreground leading-snug">{op.goal}</p>
                  <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                    <span className="text-xs text-muted-foreground">{op.launchedByName}</span>
                    {/* Show all linked issues — prefer issueNumbers array, fall back to single issueNumber */}
                    {(() => {
                      const nums: number[] = op.issueNumbers
                        ? (() => { try { return JSON.parse(op.issueNumbers) } catch { return [] } })()
                        : op.issueNumber ? [op.issueNumber] : []
                      const titles: string[] = op.issueTitles
                        ? (() => { try { return JSON.parse(op.issueTitles) } catch { return [] } })()
                        : op.issueTitle ? [op.issueTitle] : []
                      return nums.map((n: number, i: number) => (
                        <a
                          key={n}
                          href={`https://github.com/${op.repo}/issues/${n}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-gold transition-colors"
                        >
                          <span className="font-mono">#{n}</span>
                          {titles[i] && <span className="truncate max-w-[160px]">{titles[i]}</span>}
                        </a>
                      ))
                    })()}
                    {op.issuesClosed === 1 && (
                      <span className="flex items-center gap-1 text-xs text-green-400">
                        <CheckCircle2 className="h-3 w-3" /> Issues closed
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Pipeline timeline */}
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-0">
              {PIPELINE_STAGES.map((stage, i) => {
                const done = currentStageIdx > i
                const active = currentStageIdx === i && status !== 'FAILED'
                const failed = status === 'FAILED' && i === currentStageIdx
                return (
                  <div key={stage} className="flex items-center">
                    <div className="flex flex-col items-center gap-1">
                      <div className={`h-2.5 w-2.5 rounded-full transition-colors ${
                        failed ? 'bg-destructive' :
                        done ? 'bg-gold' :
                        active ? 'bg-gold animate-pulse' : 'bg-muted-foreground/20'
                      }`} />
                      <span className={`text-[0.58rem] uppercase tracking-wide ${
                        active ? 'text-gold' : done ? 'text-gold/50' : 'text-muted-foreground/30'
                      }`}>{stage}</span>
                    </div>
                    {i < PIPELINE_STAGES.length - 1 && (
                      <div className={`h-px w-10 mb-3.5 mx-1 ${done ? 'bg-gold/50' : 'bg-muted-foreground/15'}`} />
                    )}
                  </div>
                )
              })}
              {status === 'FAILED' && (
                <div className="ml-3 flex items-center gap-1 text-xs status-failed mb-3.5">
                  <XCircle className="h-3 w-3" /> Failed
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Execution controls */}
        <ControlBar id={id} status={status} onMutate={mutateOp} router={router} />

        {/* Agent activity + Config/DAG */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3">
            <AgentGraph notes={notes} />
          </div>
          <div className="lg:col-span-2 space-y-4">
            {op && <MetaCard op={op} />}
            {op?.dagState && <DagSummary dagState={op.dagState} />}
          </div>
        </div>

        {/* Build trace */}
        <NotesTrace notes={notes} isRunning={status === 'RUNNING'} />

        {/* Sub-executions (child agent runs parsed from log stream) */}
        <SubExecutions id={id} isTerminal={isTerminal} />

        {/* Log stream */}
        <LogStream id={id} isTerminal={isTerminal} />

        {/* Raw DAG state for deep debugging */}
        {op?.dagState && <RawState dagState={op.dagState} />}
      </div>
    </>
  )
}

// ─── Control Bar ─────────────────────────────────────────────────────────────

type ControlAction = 'pause' | 'resume' | 'cancel' | 'resume-build'

function ControlBar({
  id,
  status,
  onMutate,
  router,
}: {
  id: string
  status: string
  onMutate: () => void
  router: ReturnType<typeof useRouter>
}) {
  const [loading, setLoading] = useState<ControlAction | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function act(action: ControlAction) {
    setLoading(action)
    setError(null)
    try {
      const res = await fetch(`/api/ops/${id}/${action}`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? `Error ${res.status}`)
        return
      }
      if (action === 'resume-build' && data.executionId) {
        router.push(`/ops/${data.executionId}`)
        return
      }
      onMutate()
    } catch {
      setError('Network error')
    } finally {
      setLoading(null)
    }
  }

  // Determine which buttons to show based on status
  const isRunning  = status === 'RUNNING'
  const isPaused   = status === 'PAUSED'
  const isFailed   = status === 'FAILED'
  const isCancelled = status === 'CANCELLED'
  const canResumeBuild = isFailed || isCancelled

  if (!isRunning && !isPaused && !canResumeBuild) return null

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {isRunning && (
        <ControlBtn
          label="Pause"
          icon={<Pause className="h-3.5 w-3.5" />}
          action="pause"
          loading={loading}
          onClick={() => act('pause')}
          variant="yellow"
        />
      )}
      {isPaused && (
        <ControlBtn
          label="Resume"
          icon={<Play className="h-3.5 w-3.5" />}
          action="resume"
          loading={loading}
          onClick={() => act('resume')}
          variant="green"
        />
      )}
      {(isRunning || isPaused) && (
        <ControlBtn
          label="Cancel"
          icon={<Ban className="h-3.5 w-3.5" />}
          action="cancel"
          loading={loading}
          onClick={() => act('cancel')}
          variant="red"
        />
      )}
      {canResumeBuild && (
        <ControlBtn
          label="Resume Build"
          icon={<RotateCcw className="h-3.5 w-3.5" />}
          action="resume-build"
          loading={loading}
          onClick={() => act('resume-build')}
          variant="gold"
        />
      )}
      {error && (
        <span className="text-xs text-red-400 flex items-center gap-1">
          <XCircle className="h-3 w-3" /> {error}
        </span>
      )}
    </div>
  )
}

const VARIANT_CLASSES: Record<string, string> = {
  yellow: 'border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10',
  green:  'border-green-500/40  text-green-400  hover:bg-green-500/10',
  red:    'border-red-500/40    text-red-400    hover:bg-red-500/10',
  gold:   'border-gold/40       text-gold       hover:bg-gold/10',
}

function ControlBtn({
  label,
  icon,
  action,
  loading,
  onClick,
  variant,
}: {
  label: string
  icon: React.ReactNode
  action: ControlAction
  loading: ControlAction | null
  onClick: () => void
  variant: string
}) {
  const busy = loading === action
  const disabled = loading !== null
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${VARIANT_CLASSES[variant]}`}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      {label}
    </button>
  )
}

// ─── Sub-Executions (DAG) ─────────────────────────────────────────────────────

interface DagNode {
  execution_id: string
  reasoner_id: string
  status: string
  started_at: string
  completed_at?: string
  duration_ms?: number
  workflow_depth: number
  children: DagNode[] | null
}

// Flatten DAG tree into a list, skipping the root (build) node itself
function flattenDag(node: DagNode, skipRoot = true): DagNode[] {
  const out: DagNode[] = []
  if (!skipRoot) out.push(node)
  for (const child of node.children ?? []) {
    out.push(...flattenDag(child, false))
  }
  return out
}

function SubExecutions({ id, isTerminal }: { id: string; isTerminal: boolean }) {
  const [expanded, setExpanded] = useState(true)
  const [openChild, setOpenChild] = useState<string | null>(null)
  const [childLogs, setChildLogs] = useState<Record<string, LogEntry[]>>({})
  const [childLoading, setChildLoading] = useState<string | null>(null)

  const { data: dagData } = useSWR(
    id ? `/api/ops/${id}/dag` : null,
    fetcher,
    { refreshInterval: isTerminal ? 0 : 5000 }
  )

  async function loadChildLogs(childId: string) {
    if (childLogs[childId] !== undefined) {
      setOpenChild(open => open === childId ? null : childId)
      return
    }
    setChildLoading(childId)
    setOpenChild(childId)
    try {
      const res = await fetch(`/api/ops/${childId}/logs`)
      const data = await res.json()
      const logs: LogEntry[] = Array.isArray(data) ? data : (data.logs ?? data.entries ?? [])
      setChildLogs(prev => ({ ...prev, [childId]: logs }))
    } catch {
      setChildLogs(prev => ({ ...prev, [childId]: [] }))
    } finally {
      setChildLoading(null)
    }
  }

  const root: DagNode | null = dagData?.dag ?? null
  const nodes = root ? flattenDag(root) : []
  if (nodes.length === 0) return null

  const mapStatus = (s: string): 'running' | 'completed' | 'failed' =>
    s === 'succeeded' || s === 'completed' ? 'completed'
    : s === 'failed' || s === 'agent_error' ? 'failed'
    : 'running'

  const statusColors = {
    running:   'text-gold border-gold/30 bg-gold/5',
    completed: 'text-green-400 border-green-500/30 bg-green-500/5',
    failed:    'text-red-400 border-red-500/30 bg-red-500/5',
  }
  const statusDot = {
    running:   'bg-gold animate-pulse',
    completed: 'bg-green-400',
    failed:    'bg-red-400',
  }

  return (
    <Card>
      <CardHeader className="pb-2 pt-3 px-4">
        <button className="flex items-center justify-between w-full" onClick={() => setExpanded(e => !e)}>
          <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Agent Executions · {nodes.length}
          </CardTitle>
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
        </button>
      </CardHeader>
      {expanded && (
        <CardContent className="px-4 pb-4 space-y-1.5">
          {nodes.map(node => {
            const st = mapStatus(node.status)
            const indent = Math.max(0, node.workflow_depth - 1)
            const durationSec = node.duration_ms ? (node.duration_ms / 1000).toFixed(1) + 's' : null
            return (
              <div key={node.execution_id} style={{ marginLeft: indent * 16 }}>
                <button
                  onClick={() => loadChildLogs(node.execution_id)}
                  className={`w-full flex items-center gap-2.5 rounded border px-3 py-2 text-left transition-colors hover:bg-muted/20 ${statusColors[st]}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusDot[st]}`} />
                  <span className="text-xs font-medium flex-1">{AGENT_LABELS[node.reasoner_id] ?? node.reasoner_id}</span>
                  {durationSec && <span className="text-[0.62rem] text-muted-foreground">{durationSec}</span>}
                  <span className="font-mono text-[0.6rem] text-muted-foreground/50 hidden sm:block">{node.execution_id.slice(-8)}</span>
                  {childLoading === node.execution_id
                    ? <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                    : openChild === node.execution_id
                      ? <ChevronUp className="h-3 w-3 shrink-0" />
                      : <ChevronDown className="h-3 w-3 shrink-0" />}
                </button>

                {openChild === node.execution_id && childLogs[node.execution_id] && (
                  <div className="mt-1 ml-2 rounded border border-border/40 bg-muted/20 p-3 max-h-64 overflow-y-auto font-mono text-[0.65rem] space-y-0.5">
                    {childLogs[node.execution_id].length === 0 ? (
                      <p className="text-muted-foreground italic text-xs font-sans not-italic">
                        No logs stored for this agent execution.
                      </p>
                    ) : (
                      childLogs[node.execution_id].map((entry, i) => (
                        <div key={entry.event_id ?? entry.seq ?? i} className="flex gap-2 leading-snug">
                          <span className="text-muted-foreground/40 shrink-0 tabular-nums">{formatTime(entry.ts)}</span>
                          <span className={`shrink-0 w-12 ${LEVEL_COLORS[entry.level] ?? 'text-muted-foreground'}`}>{entry.level}</span>
                          <span className="text-foreground/80 break-all">{entry.message}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </CardContent>
      )}
    </Card>
  )
}

// ─── Raw State ────────────────────────────────────────────────────────────────

function RawState({ dagState }: { dagState: Record<string, unknown> }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <Card>
      <CardHeader className="pb-2 pt-3 px-4">
        <button className="flex items-center justify-between w-full" onClick={() => setExpanded(e => !e)}>
          <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Raw DAG State
          </CardTitle>
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
        </button>
      </CardHeader>
      {expanded && (
        <CardContent className="px-4 pb-4">
          <pre className="max-h-96 overflow-y-auto text-[0.65rem] font-mono text-muted-foreground bg-muted/20 rounded p-3 whitespace-pre-wrap break-all">
            {JSON.stringify(dagState, null, 2)}
          </pre>
        </CardContent>
      )}
    </Card>
  )
}

// ─── Notes Trace ─────────────────────────────────────────────────────────────

function NotesTrace({ notes, isRunning }: { notes: Note[]; isRunning: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [notes.length])

  return (
    <Card>
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Build Trace
          </CardTitle>
          {isRunning && (
            <span className="flex items-center gap-1 text-xs text-gold">
              <Radio className="h-3 w-3 animate-pulse" /> Live
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <div ref={scrollRef} className="max-h-80 overflow-y-auto space-y-2 pr-1">
          {notes.length === 0 && (
            <p className="text-xs text-muted-foreground italic">Waiting for build to start...</p>
          )}
          {notes.map((note, i) => (
            <div key={i} className="flex gap-2 text-xs group">
              <span className="text-muted-foreground/50 font-mono shrink-0 mt-0.5 tabular-nums">
                {formatTime(note.timestamp)}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-foreground leading-snug">{note.message}</p>
                {note.tags.length > 0 && (
                  <div className="flex gap-1 flex-wrap mt-0.5">
                    {note.tags.map(tag => (
                      <span key={tag} className={`rounded px-1 py-0 text-[0.6rem] font-medium ${TAG_COLORS[tag] ?? 'bg-muted text-muted-foreground'}`}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Agent Graph ──────────────────────────────────────────────────────────────

function AgentGraph({ notes }: { notes: Note[] }) {
  const [expanded, setExpanded] = useState(true)

  // Derive which agents have been dispatched from note tags + messages
  const agents = deriveAgents(notes)
  if (agents.length === 0) return null

  return (
    <Card>
      <CardHeader className="pb-2 pt-3 px-4">
        <button
          className="flex items-center justify-between w-full"
          onClick={() => setExpanded(e => !e)}
        >
          <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Agent Activity · {agents.length}
          </CardTitle>
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
        </button>
      </CardHeader>
      {expanded && (
        <CardContent className="px-4 pb-4">
          <div className="flex flex-wrap gap-2">
            {agents.map(agent => (
              <AgentPill key={agent.id} agent={agent} />
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  )
}

function AgentPill({ agent }: { agent: AgentNode }) {
  const colors = {
    pending:   'bg-muted/50 text-muted-foreground border-border/40',
    running:   'bg-gold/10 text-gold border-gold/40',
    completed: 'bg-green-500/10 text-green-400 border-green-500/30',
    failed:    'bg-red-500/10 text-red-400 border-red-500/30',
  }

  return (
    <div className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${colors[agent.status]}`}>
      {agent.status === 'running' && <span className="h-1.5 w-1.5 rounded-full bg-gold animate-pulse" />}
      {agent.status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
      {agent.status === 'failed' && <XCircle className="h-3 w-3" />}
      {agent.label}
    </div>
  )
}

// Derive agent statuses from notes (notes have tags that tell us which phase is running)
function deriveAgents(notes: Note[]): AgentNode[] {
  const seen = new Map<string, AgentNode>()

  // Phase → agent mapping based on SWE-AF's tag conventions
  const TAG_AGENT_MAP: Record<string, string[]> = {
    git_init:       ['run_git_init'],
    plan:           ['plan', 'run_product_manager', 'run_architect', 'run_tech_lead', 'run_sprint_planner'],
    issue_writing:  ['run_issue_writer'],
    coding_loop:    ['run_coder'],
    review:         ['run_code_reviewer'],
    qa:             ['run_qa'],
    qa_synthesis:   ['run_qa_synthesizer'],
    issue_advisor:  ['run_issue_advisor'],
    retry_advisor:  ['run_retry_advisor'],
    replanning:     ['run_replanner'],
    merge:          ['run_merger'],
    integration:    ['run_integration_tester'],
    verify:         ['run_verifier', 'generate_fix_issues'],
    finalize:       ['run_repo_finalize'],
    pr:             ['run_github_pr'],
  }

  const COMPLETED_SUFFIXES = ['complete', 'done', 'success', 'finished']
  const FAILED_SUFFIXES = ['failed', 'error', 'unrecoverable']

  for (const note of notes) {
    const tags = note.tags
    const msg = note.message.toLowerCase()

    for (const tag of tags) {
      const agentIds = TAG_AGENT_MAP[tag]
      if (!agentIds) continue

      for (const agentId of agentIds) {
        if (!seen.has(agentId)) {
          // Determine status from message
          const isFailed = FAILED_SUFFIXES.some(s => msg.includes(s))
          const isCompleted = !isFailed && COMPLETED_SUFFIXES.some(s => msg.includes(s))

          seen.set(agentId, {
            id: agentId,
            label: AGENT_LABELS[agentId] ?? agentId,
            status: isFailed ? 'failed' : isCompleted ? 'completed' : 'running',
            dispatchedAt: note.timestamp,
          })
        } else {
          // Update existing entry status
          const existing = seen.get(agentId)!
          const isFailed = FAILED_SUFFIXES.some(s => msg.includes(s))
          const isCompleted = !isFailed && COMPLETED_SUFFIXES.some(s => msg.includes(s))
          if (isFailed) existing.status = 'failed'
          else if (isCompleted && existing.status === 'running') existing.status = 'completed'
        }
      }
    }
  }

  // Also always show "build" as running/completed
  if (notes.length > 0 && !seen.has('build')) {
    seen.set('build', { id: 'build', label: 'Build', status: 'running' })
  }

  return Array.from(seen.values())
}

// ─── Log Stream ───────────────────────────────────────────────────────────────

const LOG_LEVELS = ['all', 'info', 'warning', 'error'] as const
type LogLevel = typeof LOG_LEVELS[number]

function LogStream({ id, isTerminal }: { id: string; isTerminal: boolean }) {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [connected, setConnected] = useState(false)
  const [level, setLevel] = useState<LogLevel>('all')
  const [expanded, setExpanded] = useState(true)
  const esRef = useRef<EventSource | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const seenIds = useRef<Set<number>>(new Set())

  // Polling fallback: fetch logs every 10s during active execution to catch SSE gaps
  const { data: polledLogsData } = useSWR(id && !isTerminal ? `/api/ops/${id}/logs` : null, fetcher, { refreshInterval: isTerminal ? 0 : 10000 })

  // Load historical logs on mount — seeds the view even after execution ends
  useEffect(() => {
    if (!id) return
    fetch(`/api/ops/${id}/logs`)
      .then(r => r.json())
      .then(data => {
        const logs: LogEntry[] = Array.isArray(data) ? data : (data.logs ?? data.entries ?? [])
        if (logs.length === 0) return
        setEntries(logs.slice(-500))
        logs.forEach(e => {
          const key = e.event_id ?? e.seq
          if (key != null) seenIds.current.add(key)
        })
      })
      .catch(() => {})
  }, [id])

  // Merge polled logs with SSE stream — deduplicate via seenIds
  useEffect(() => {
    if (!polledLogsData) return

    const logs: LogEntry[] = Array.isArray(polledLogsData)
      ? polledLogsData
      : (polledLogsData.logs ?? polledLogsData.entries ?? [])

    if (logs.length === 0) return

    const newLogs: LogEntry[] = []
    for (const entry of logs) {
      const key = entry.event_id ?? entry.seq
      if (key != null && !seenIds.current.has(key)) {
        seenIds.current.add(key)
        newLogs.push(entry)
      }
    }

    if (newLogs.length > 0) {
      setEntries(prev => [...prev, ...newLogs].slice(-500))
    }
  }, [polledLogsData])

  // Open SSE stream only while execution is live
  useEffect(() => {
    if (!id || isTerminal) return

    const es = new EventSource(`/api/ops/${id}/stream`)
    esRef.current = es

    es.onopen = () => setConnected(true)

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'connected') return
        const entry = data as LogEntry
        const key = entry.event_id ?? entry.seq
        if (key != null && seenIds.current.has(key)) return
        if (key != null) seenIds.current.add(key)
        setEntries(prev => [...prev.slice(-499), entry])
      } catch {
        // ignore parse errors
      }
    }

    es.onerror = () => setConnected(false)

    return () => {
      es.close()
      esRef.current = null
      setConnected(false)
    }
  }, [id, isTerminal])

  useEffect(() => {
    const el = scrollRef.current
    if (el && entries.length > 0) el.scrollTop = el.scrollHeight
  }, [entries.length])

  const filtered = level === 'all'
    ? entries
    : entries.filter(e => e.level === level)

  return (
    <Card className="h-full">
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-center justify-between">
          <button
            className="flex items-center gap-2"
            onClick={() => setExpanded(e => !e)}
          >
            <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Log Stream
            </CardTitle>
            {connected
              ? <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
              : <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />}
          </button>
          {expanded && (
            <div className="flex gap-0.5">
              {LOG_LEVELS.map(l => (
                <button
                  key={l}
                  onClick={() => setLevel(l)}
                  className={`px-1.5 py-0.5 text-[0.6rem] rounded uppercase tracking-wide transition-colors ${
                    level === l ? 'bg-gold/20 text-gold' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      </CardHeader>
      {expanded && (
        <CardContent className="px-4 pb-4">
          <div ref={scrollRef} className="h-[28rem] overflow-y-auto space-y-1 font-mono text-[0.68rem]">
            {filtered.length === 0 && (
              <p className="text-muted-foreground italic text-xs">
                {isTerminal ? 'No logs recorded.' : connected ? 'Waiting for log events...' : 'Connecting...'}
              </p>
            )}
            {filtered.map((entry, i) => (
              <div key={entry.event_id ?? entry.seq ?? i} className="flex gap-2 leading-snug">
                <span className="text-muted-foreground/40 shrink-0 tabular-nums">
                  {formatTime(entry.ts)}
                </span>
                <span className={`shrink-0 w-12 ${LEVEL_COLORS[entry.level] ?? 'text-muted-foreground'}`}>
                  {entry.level}
                </span>
                <span className="text-muted-foreground/70 shrink-0">{entry.reasoner_id}</span>
                <span className="text-foreground/80 break-all">{entry.message}</span>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  )
}

// ─── Meta + DAG Summary ───────────────────────────────────────────────────────

function MetaCard({ op }: { op: Record<string, string | number | null> }) {
  const fields = [
    { label: 'Repo', value: op.repo },
    { label: 'Runtime', value: op.runtime },
    { label: 'Default model', value: op.modelDefault },
    { label: 'Coder model', value: op.modelCoder },
    { label: 'Launched by', value: op.launchedByName },
    { label: 'Issue', value: op.issueNumber ? `#${op.issueNumber}` : null },
  ].filter(f => f.value)

  return (
    <Card>
      <CardHeader className="pb-2 pt-3 px-4">
        <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Config</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 grid grid-cols-2 gap-x-4 gap-y-2">
        {fields.map(({ label, value }) => (
          <div key={label}>
            <p className="text-[0.6rem] uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="text-xs text-foreground font-mono truncate">{String(value)}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function DagSummary({ dagState }: { dagState: Record<string, unknown> }) {
  const completed = (dagState.completed_issues as unknown[] | undefined)?.length ?? 0
  const failed = (dagState.failed_issues as unknown[] | undefined)?.length ?? 0
  const debt = (dagState.accumulated_debt as unknown[] | undefined)?.length ?? 0

  if (completed + failed + debt === 0) return null

  return (
    <Card>
      <CardHeader className="pb-2 pt-3 px-4">
        <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">DAG Summary</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 grid grid-cols-3 gap-3 text-center">
        <div>
          <p className="text-lg font-bold status-completed">{completed}</p>
          <p className="text-[0.6rem] text-muted-foreground uppercase tracking-wide">Completed</p>
        </div>
        <div>
          <p className="text-lg font-bold status-failed">{failed}</p>
          <p className="text-[0.6rem] text-muted-foreground uppercase tracking-wide">Failed</p>
        </div>
        <div>
          <p className={`text-lg font-bold ${debt > 0 ? 'text-yellow-400' : 'text-muted-foreground'}`}>{debt}</p>
          <p className="text-[0.6rem] text-muted-foreground uppercase tracking-wide">Debt Items</p>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Stage Derivation ─────────────────────────────────────────────────────────

// Map note tags → pipeline stages. Tags are ordered most-specific-last so later
// phases overwrite earlier ones as notes accumulate.
const TAG_STAGE_MAP: Record<string, string> = {
  // Phase 1 — Planning
  start:          'PLANNING',
  parallel:       'PLANNING',
  git_init:       'PLANNING',
  plan:           'PLANNING',
  planning:       'PLANNING',
  prd:            'PLANNING',
  architecture:   'PLANNING',
  sprint:         'PLANNING',
  issue_writing:  'PLANNING',
  // Phase 2 — Executing
  coding_loop:    'EXECUTING',
  coding:         'EXECUTING',
  coder:          'EXECUTING',
  review:         'EXECUTING',
  qa:             'EXECUTING',
  qa_synthesis:   'EXECUTING',
  issue_advisor:  'EXECUTING',
  retry_advisor:  'EXECUTING',
  replanning:     'EXECUTING',
  merge:          'EXECUTING',
  integration:    'EXECUTING',
  // Phase 3 — Verifying
  verify:         'VERIFYING',
  verification:   'VERIFYING',
  finalize:       'VERIFYING',
  // Phase 4 — Done: only PR-creation tags qualify; generic "complete"/"success"
  // are emitted at the end of every phase so must NOT map here.
  github_pr:      'COMPLETED',
}

const STAGE_ORDER = ['PENDING', 'PLANNING', 'EXECUTING', 'VERIFYING', 'COMPLETED']

function deriveStage(notes: Note[], dbStatus: string): string {
  // Terminal states from DB are always authoritative
  if (dbStatus === 'COMPLETED') return 'COMPLETED'
  if (dbStatus === 'FAILED')    return 'FAILED'
  if (dbStatus === 'CANCELLED') return 'FAILED'
  if (dbStatus === 'PENDING' && notes.length === 0) return 'PENDING'

  // Walk all note tags and advance to the highest stage seen
  let maxStageIdx = 0
  for (const note of notes) {
    for (const tag of note.tags) {
      const mapped = TAG_STAGE_MAP[tag]
      if (mapped) {
        const idx = STAGE_ORDER.indexOf(mapped)
        if (idx > maxStageIdx) maxStageIdx = idx
      }
    }
  }

  return STAGE_ORDER[maxStageIdx] ?? 'PLANNING'
}

// Also extend STATUS_CFG to cover pipeline stages
const STAGE_CFG: Record<string, { label: string; color: string }> = {
  PENDING:   { label: 'Pending',   color: 'text-muted-foreground' },
  PLANNING:  { label: 'Planning',  color: 'status-running' },
  EXECUTING: { label: 'Executing', color: 'status-running' },
  VERIFYING: { label: 'Verifying', color: 'status-running' },
  COMPLETED: { label: 'Completed', color: 'status-completed' },
  FAILED:    { label: 'Failed',    color: 'status-failed' },
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(ts: string): string {
  if (!ts) return ''
  const d = new Date(ts)
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
