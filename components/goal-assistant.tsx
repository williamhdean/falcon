'use client'

import { useState, useRef, useEffect } from 'react'
import { X, Send, Sparkles, Check, RefreshCw, Lightbulb } from 'lucide-react'

interface Issue {
  number: number
  title: string
  body: string | null
}

interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface Props {
  repo: string
  currentGoal: string
  currentContext: string
  issues?: Issue[]
  repoAnalysis?: string
  onApply: (goal: string, context?: string) => void
  onClose: () => void
}

const STARTER_PROMPTS = [
  "Help me write a clear goal for this task",
  "What would make a good next issue to tackle?",
  "Review the open issues and suggest what to work on",
  "My goal draft is vague — help me sharpen it",
]

function parseSuggested(text: string): { goal: string; context: string } | null {
  const goalMatch = text.match(/\*\*Suggested Goal:\*\*\s*\n([\s\S]*?)(?=\n\*\*|$)/)
  const ctxMatch = text.match(/\*\*Additional Context(?:\s*\(optional\))?:\*\*\s*\n([\s\S]*?)(?=\n\n[^*\n]|$)/)
  if (!goalMatch) return null
  return {
    goal: goalMatch[1].trim(),
    context: ctxMatch?.[1]?.trim() ?? '',
  }
}

export function GoalAssistant({ repo, currentGoal, currentContext, issues, repoAnalysis, onApply, onClose }: Props) {
  const [history, setHistory] = useState<Message[]>([])
  const [streaming, setStreaming] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [input, setInput] = useState('')
  const [suggested, setSuggested] = useState<{ goal: string; context: string } | null>(null)
  const [applied, setApplied] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history, streamingText])

  async function send(msg: string) {
    if (!msg.trim() || streaming) return
    const newHistory: Message[] = [...history, { role: 'user', content: msg }]
    setHistory(newHistory)
    setInput('')
    setStreaming(true)
    setStreamingText('')
    setSuggested(null)
    setApplied(false)

    try {
      const res = await fetch('/api/goal-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          history: history,
          context: {
            repo,
            currentGoal,
            currentContext,
            issues: issues?.slice(0, 20),
            repoAnalysis,
          },
        }),
      })

      if (!res.ok || !res.body) throw new Error('Stream failed')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let full = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        full += decoder.decode(value, { stream: true })
        setStreamingText(full)
      }

      setHistory((h) => [...h, { role: 'assistant', content: full }])
      setStreamingText('')
      setSuggested(parseSuggested(full))
    } catch {
      setHistory((h) => [...h, { role: 'assistant', content: '⚠ Could not reach Claude.' }])
    } finally {
      setStreaming(false)
    }
  }

  function apply() {
    if (!suggested) return
    onApply(suggested.goal, suggested.context || undefined)
    setApplied(true)
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(input.trim())
    }
  }

  const allMessages = [
    ...history,
    ...(streamingText ? [{ role: 'assistant' as const, content: streamingText }] : []),
  ]

  return (
    <div className="flex flex-col h-full border-l border-border bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-gold" />
          <span className="text-sm font-semibold">Goal Assistant</span>
          {repoAnalysis && (
            <span className="text-[0.6rem] px-1.5 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-500/20">
              repo analyzed
            </span>
          )}
        </div>
        <button onClick={onClose} className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 min-h-0">

        {/* Starter prompts when empty */}
        {allMessages.length === 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">What would you like help with?</p>
            {STARTER_PROMPTS.map((p) => (
              <button
                key={p}
                onClick={() => send(p)}
                className="w-full text-left text-xs px-3 py-2 rounded-lg border border-border/60 bg-muted/20 hover:bg-muted/40 hover:border-gold/30 transition-colors text-foreground/80 flex items-center gap-2"
              >
                <Lightbulb className="h-3 w-3 text-gold/60 shrink-0" />
                {p}
              </button>
            ))}
            {repo && (
              <button
                onClick={() => send(`Analyze the repo ${repo} — what are the highest-value issues to tackle next based on the open issues?`)}
                className="w-full text-left text-xs px-3 py-2 rounded-lg border border-gold/20 bg-gold/5 hover:bg-gold/10 transition-colors text-gold/80 flex items-center gap-2"
              >
                <RefreshCw className="h-3 w-3 shrink-0" />
                Analyze {repo} and suggest next steps
              </button>
            )}
          </div>
        )}

        {/* Messages */}
        {allMessages.map((msg, i) => (
          <div key={i} className={msg.role === 'user' ? 'flex justify-end' : ''}>
            {msg.role === 'user' ? (
              <div className="max-w-[85%] rounded-lg px-3 py-2 bg-gold/10 border border-gold/20 text-xs text-foreground">
                {msg.content}
              </div>
            ) : (
              <div className="text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                {msg.content}
                {i === allMessages.length - 1 && streaming && (
                  <span className="inline-block w-1 h-3.5 bg-gold ml-0.5 animate-pulse align-text-bottom" />
                )}
              </div>
            )}
          </div>
        ))}

        <div ref={bottomRef} />
      </div>

      {/* Suggested goal apply bar */}
      {suggested && (
        <div className="px-4 py-3 border-t border-border/50 bg-muted/10 shrink-0 space-y-2">
          <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground font-medium">Suggested Goal</p>
          <p className="text-xs text-foreground line-clamp-3">{suggested.goal}</p>
          <button
            onClick={apply}
            disabled={applied}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gold text-background hover:bg-gold/90 transition-colors disabled:opacity-60 w-full justify-center"
          >
            {applied
              ? <><Check className="h-3 w-3" /> Applied</>
              : <><Check className="h-3 w-3" /> Apply to Launcher</>
            }
          </button>
        </div>
      )}

      {/* Input */}
      <div className="px-4 py-3 border-t border-border shrink-0">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Ask anything…"
            rows={2}
            disabled={streaming}
            className="flex-1 resize-none rounded-lg bg-muted/30 border border-border px-3 py-2 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-gold/50 disabled:opacity-50"
          />
          <button
            onClick={() => send(input.trim())}
            disabled={streaming || !input.trim()}
            className="self-end p-2 rounded-lg bg-gold/10 text-gold border border-gold/30 hover:bg-gold/20 transition-colors disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
