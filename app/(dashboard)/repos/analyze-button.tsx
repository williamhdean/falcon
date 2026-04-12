'use client'

import { useState } from 'react'
import { ScanSearch, CheckCircle2, Loader2, X, Copy, Check } from 'lucide-react'

interface Analysis {
  repo: string
  content: string
  summary: string | null
  analyzedAt: number
  analyzedBy: string
}

interface Props {
  repo: string          // short name e.g. "ocs-little-ripple"
  initialAnalysis: Analysis | null
}

export function AnalyzeButton({ repo, initialAnalysis }: Props) {
  const [analysis, setAnalysis] = useState<Analysis | null>(initialAnalysis)
  const [analyzing, setAnalyzing] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function runAnalysis() {
    setAnalyzing(true)
    setStreamText('')
    setError(null)
    setOpen(true)

    try {
      const res = await fetch(`/api/github/repos/${repo}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      if (!res.ok || !res.body) throw new Error('Analysis failed')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let full = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        full += decoder.decode(value, { stream: true })
        // Strip sentinel markers from display
        const display = full
          .replace(/---DONE---/g, '')
          .replace(/---ERROR---[^\n]*/g, '')
        setStreamText(display)
      }

      // Re-fetch the saved analysis
      const saved = await fetch(`/api/github/repos/${repo}/analyze`).then(r => r.json())
      if (saved.analysis) setAnalysis(saved.analysis)
      if (full.includes('---ERROR---')) {
        const errMsg = full.match(/---ERROR---(.+)/)?.[1] ?? 'Unknown error'
        setError(errMsg)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  async function copyContent() {
    const content = analysis?.content ?? streamText
    await navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const displayContent = analysis?.content ?? streamText

  return (
    <>
      <button
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (analysis && !analyzing) { setOpen(true); return }
          runAnalysis()
        }}
        title={analysis ? 'View / re-analyze' : 'Analyze repo'}
        className={`flex items-center gap-1 text-xs transition-colors ${
          analysis
            ? 'text-green-400 hover:text-green-300'
            : 'text-muted-foreground hover:text-gold'
        }`}
      >
        {analyzing
          ? <Loader2 className="h-3 w-3 animate-spin" />
          : analysis
            ? <CheckCircle2 className="h-3 w-3" />
            : <ScanSearch className="h-3 w-3" />
        }
        <span>{analyzing ? 'Analyzing…' : analysis ? 'Analyzed' : 'Analyze'}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-background border border-border rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <ScanSearch className="h-4 w-4 text-gold" />
                <span className="font-semibold text-sm">{repo}</span>
                {analysis?.summary && (
                  <span className="text-xs text-muted-foreground truncate max-w-xs">{analysis.summary}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={copyContent} className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                  {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); runAnalysis() }}
                  disabled={analyzing}
                  className="text-xs px-2.5 py-1 rounded border border-gold/30 text-gold hover:bg-gold/10 transition-colors disabled:opacity-40"
                >
                  Re-analyze
                </button>
                <button onClick={() => setOpen(false)} className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-5 py-4 min-h-0">
              {error && (
                <p className="text-xs text-red-400 mb-3">⚠ {error}</p>
              )}
              {analyzing && !displayContent && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Fetching repo data and generating analysis…
                </div>
              )}
              {displayContent && (
                <pre className="text-xs text-foreground whitespace-pre-wrap leading-relaxed font-mono">
                  {displayContent}
                  {analyzing && <span className="inline-block w-1.5 h-3.5 bg-gold ml-0.5 animate-pulse align-text-bottom" />}
                </pre>
              )}
            </div>

            {/* Footer */}
            {analysis && (
              <div className="px-5 py-2.5 border-t border-border/50 shrink-0 flex items-center justify-between">
                <p className="text-[0.65rem] text-muted-foreground">
                  Analyzed {formatAge(analysis.analyzedAt)} · stored in Falcon
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return `${Math.floor(diff / 86400000)}d ago`
}
