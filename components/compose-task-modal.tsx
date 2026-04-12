'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { X, Send, Rocket, Sparkles, AlertTriangle, RefreshCw } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

export interface SelectedIssue {
  number: number
  title: string
  body: string | null
  labels: string[]
}

interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface Props {
  repo: string          // e.g. "no-limitz/ocs-little-ripple"
  issues: SelectedIssue[]
  onClose: () => void
}

function parseCompose(text: string): { goal: string; context: string } | null {
  const goalMatch = text.match(/\*\*Goal:\*\*\s*\n([\s\S]*?)(?=\n\*\*Additional Context:\*\*|$)/)
  const ctxMatch = text.match(/\*\*Additional Context:\*\*\s*\n([\s\S]*?)(?=\n\n[^*]|$)/)
  if (!goalMatch && !ctxMatch) return null
  return {
    goal: goalMatch?.[1]?.trim() ?? '',
    context: ctxMatch?.[1]?.trim() ?? '',
  }
}

export function ComposeTaskModal({ repo, issues, onClose }: Props) {
  const router = useRouter()
  const [history, setHistory] = useState<Message[]>([])
  const [streaming, setStreaming] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [input, setInput] = useState('')
  const [parsed, setParsed] = useState<{ goal: string; context: string } | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Auto-trigger synthesis on mount
  useEffect(() => {
    sendMessage()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history, streamingText])

  async function sendMessage(userMsg?: string) {
    if (streaming) return

    const newHistory: Message[] = userMsg
      ? [...history, { role: 'user', content: userMsg }]
      : history

    setHistory(newHistory)
    setInput('')
    setStreaming(true)
    setStreamingText('')

    try {
      const res = await fetch('/api/compose-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issues,
          message: userMsg ?? '',
          history: newHistory,
        }),
      })

      if (!res.ok || !res.body) throw new Error('Stream failed')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let full = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })
        full += chunk
        setStreamingText(full)
      }

      const assistantMsg: Message = { role: 'assistant', content: full }
      setHistory((h) => [...h, assistantMsg])
      setStreamingText('')
      setParsed(parseCompose(full))
    } catch (err) {
      setHistory((h) => [
        ...h,
        { role: 'assistant', content: '⚠ Failed to reach Claude. Check your API key.' },
      ])
    } finally {
      setStreaming(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (input.trim()) sendMessage(input.trim())
    }
  }

  function sendToLauncher() {
    if (!parsed) return
    const repoShort = repo.replace('no-limitz/', '')
    const issueNums = issues.map((i) => i.number).join(',')
    const params = new URLSearchParams({
      repo: `no-limitz/${repoShort}`,
      title: parsed.goal,
      body: parsed.context,
      issue: issues.length === 1 ? String(issues[0].number) : issueNums,
    })
    router.push(`/launch?${params.toString()}`)
    onClose()
  }

  const allMessages = [
    ...history,
    ...(streamingText ? [{ role: 'assistant' as const, content: streamingText }] : []),
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-background border border-border rounded-xl shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-gold" />
            <span className="font-semibold text-sm">Compose Task</span>
            <span className="text-xs text-muted-foreground">
              {issues.length} issue{issues.length !== 1 ? 's' : ''} selected
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Selected issues summary */}
        <div className="px-5 py-3 border-b border-border/50 bg-muted/20 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            {issues.map((i) => (
              <span key={i.number} className="text-xs px-2 py-0.5 rounded-full bg-gold/10 text-gold border border-gold/20">
                #{i.number} {i.title}
              </span>
            ))}
          </div>
        </div>

        {/* Chat */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0">
          {allMessages.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              Synthesizing…
            </div>
          )}
          {allMessages.map((msg, i) => (
            <div key={i} className={msg.role === 'user' ? 'flex justify-end' : ''}>
              {msg.role === 'user' ? (
                <div className="max-w-[80%] rounded-lg px-3 py-2 bg-gold/10 border border-gold/20 text-sm text-foreground">
                  {msg.content}
                </div>
              ) : (
                <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                  {i === allMessages.length - 1 && streaming && (
                    <span className="inline-block w-1.5 h-4 bg-gold ml-0.5 animate-pulse align-text-bottom" />
                  )}
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Parsed result preview */}
        {parsed && (
          <div className="px-5 py-3 border-t border-border/50 bg-muted/10 shrink-0 space-y-2">
            <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground font-medium">Extracted for Launcher</p>
            <div className="grid gap-1.5 text-xs">
              <div>
                <span className="text-muted-foreground">Goal: </span>
                <span className="text-foreground">{parsed.goal || <em className="text-muted-foreground">not yet parsed</em>}</span>
              </div>
              {parsed.context && (
                <div>
                  <span className="text-muted-foreground">Context: </span>
                  <span className="text-foreground line-clamp-2">{parsed.context}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Input + actions */}
        <div className="px-5 py-4 border-t border-border shrink-0 space-y-3">
          <div className="flex gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Refine the task, add constraints, ask Claude to adjust…"
              rows={2}
              disabled={streaming}
              className="flex-1 resize-none rounded-lg bg-muted/30 border border-border px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-gold/50 disabled:opacity-50"
            />
            <button
              onClick={() => input.trim() && sendMessage(input.trim())}
              disabled={streaming || !input.trim()}
              className="self-end p-2.5 rounded-lg bg-gold/10 text-gold border border-gold/30 hover:bg-gold/20 transition-colors disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-[0.65rem] text-muted-foreground">Enter to send · Shift+Enter for newline</p>
            <button
              onClick={sendToLauncher}
              disabled={!parsed?.goal}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-gold text-background hover:bg-gold/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Rocket className="h-3.5 w-3.5" />
              Send to Launcher
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
