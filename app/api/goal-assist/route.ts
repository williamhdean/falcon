import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SYSTEM_PROMPT = `You are a senior engineering lead helping a developer write a precise, actionable task goal for an autonomous SWE agent called SWE-AF.

SWE-AF takes a **goal** (1-3 sentences, specific and measurable) and optional **additional_context** (acceptance criteria, constraints, file hints). The agent spins up a full engineering team — product manager, architect, coders, reviewers, verifier — to build it autonomously.

Your role is to help the user craft the best possible goal. You can:
- Ask 1-2 clarifying questions if the goal is vague (don't ask more than needed)
- Review open issues in the repo if they share them
- Analyze the repo context to suggest high-value next steps
- Refine a draft goal into something tight and agent-ready
- Warn if a goal is too broad, too narrow, or ambiguous

When you suggest a goal, format it clearly:

**Suggested Goal:**
<the goal string — 1-3 sentences, action-oriented>

**Additional Context (optional):**
<acceptance criteria, constraints, file paths if relevant — or omit if not needed>

Keep your conversational tone sharp and practical — you're a peer, not a teacher. If you have enough info, lead with a suggestion rather than questions.`

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const history: Array<{ role: 'user' | 'assistant'; content: string }> = body.history ?? []
  const userMessage: string = body.message
  const context: {
    repo?: string
    currentGoal?: string
    currentContext?: string
    issues?: Array<{ number: number; title: string; body: string | null }>
    repoAnalysis?: string
  } = body.context ?? {}

  if (!userMessage) {
    return NextResponse.json({ error: 'message required' }, { status: 400 })
  }

  // Build a rich system context suffix
  const contextLines: string[] = []
  if (context.repo) contextLines.push(`Current repo: ${context.repo}`)
  if (context.currentGoal) contextLines.push(`Current draft goal: "${context.currentGoal}"`)
  if (context.currentContext) contextLines.push(`Current additional context:\n${context.currentContext}`)
  if (context.issues?.length) {
    contextLines.push(
      `Open issues in repo:\n${context.issues
        .map((i) => `  #${i.number}: ${i.title}${i.body ? ` — ${i.body.slice(0, 120)}` : ''}`)
        .join('\n')}`
    )
  }
  if (context.repoAnalysis) {
    contextLines.push(`Repo CLAUDE.md analysis (authoritative context about this codebase):\n${context.repoAnalysis.slice(0, 3000)}`)
  }

  const systemWithContext = contextLines.length
    ? `${SYSTEM_PROMPT}\n\n---\nCurrent launcher context:\n${contextLines.join('\n')}`
    : SYSTEM_PROMPT

  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [
    ...history,
    { role: 'user', content: userMessage },
  ]

  const stream = await client.messages.stream({
    model: 'claude-opus-4-6',
    max_tokens: 1024,
    system: systemWithContext,
    messages,
  })

  const encoder = new TextEncoder()
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
            controller.enqueue(encoder.encode(chunk.delta.text))
          }
        }
      } finally {
        controller.close()
      }
    },
  })

  return new NextResponse(readable, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
    },
  })
}
