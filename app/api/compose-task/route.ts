import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export interface IssueInput {
  number: number
  title: string
  body: string | null
  labels: string[]
}

const SYSTEM_PROMPT = `You are a senior software engineering lead helping synthesize GitHub issues into a single, well-scoped task for an autonomous SWE agent (SWE-AF).

SWE-AF takes two key inputs:
- **goal**: A concise, action-oriented description of what needs to be built/fixed (1-3 sentences max). This becomes the seed for the agent's Product Requirements Document. Be specific and measurable.
- **additional_context**: Supporting detail — acceptance criteria, constraints, design notes, relevant file paths, or anything that helps the agent scope the work correctly. Can be multiple paragraphs.

When given multiple issues:
1. Identify if they are truly related (shared code paths, dependent features, same domain). If not, flag it.
2. Synthesize a unified goal that covers all issues without losing specificity.
3. Include per-issue detail in additional_context so the agent doesn't miss anything.
4. Keep the goal tight — SWE-AF decomposes internally, so don't try to write the full plan.

Format your response as:
**Goal:**
<the goal string>

**Additional Context:**
<the context string>

Then briefly explain your synthesis reasoning (1-2 sentences).

If the issues are unrelated and shouldn't be combined, say so clearly and suggest running them as separate ops.`

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const issues: IssueInput[] = body.issues ?? []
  const userMessage: string = body.message ?? ''
  const history: Array<{ role: 'user' | 'assistant'; content: string }> = body.history ?? []

  if (issues.length === 0) {
    return NextResponse.json({ error: 'No issues provided' }, { status: 400 })
  }

  // Build the initial user message if no history yet
  const firstUserMessage = issues
    .map(
      (i) =>
        `**Issue #${i.number}: ${i.title}**${i.labels.length ? ` [${i.labels.join(', ')}]` : ''}\n${i.body?.trim() || '(no description)'}`
    )
    .join('\n\n---\n\n')

  const messages: Array<{ role: 'user' | 'assistant'; content: string }> =
    history.length === 0
      ? [{ role: 'user', content: `Please synthesize these ${issues.length} GitHub issue(s) into a SWE-AF task:\n\n${firstUserMessage}` }]
      : [
          { role: 'user', content: `Here are the issues:\n\n${firstUserMessage}` },
          ...history,
          { role: 'user', content: userMessage },
        ]

  const stream = await client.messages.stream({
    model: 'claude-opus-4-6',
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages,
  })

  const encoder = new TextEncoder()
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          if (
            chunk.type === 'content_block_delta' &&
            chunk.delta.type === 'text_delta'
          ) {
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
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
