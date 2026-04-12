import { auth, currentUser } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { db } from '@/lib/db'
import { repoAnalyses } from '@/lib/db/schema'
import { getRepoContext } from '@/lib/github'
import { eq } from 'drizzle-orm'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SYSTEM_PROMPT = `You are a senior software architect analyzing a GitHub repository for use with an autonomous SWE agent (SWE-AF / Claude Code).

Generate a CLAUDE.md file that will be committed to the repo at .claude/CLAUDE.md. This file gives the SWE agent essential context so it can work autonomously without re-discovering basics every run.

Structure your output as a valid Markdown document with these sections (omit sections where there is no useful information):

# CLAUDE.md — [Repo Name]

## Project Overview
Brief description of what this project does, who uses it, and its current stage.

## Tech Stack
- Language(s) and versions
- Frameworks and key libraries
- Database / storage
- Infrastructure / deployment

## Repository Structure
Key directories and what they contain. Focus on non-obvious structure.

## Development Commands
\`\`\`bash
# how to run dev server, tests, build, lint, etc.
\`\`\`

## Architecture Notes
Key design decisions, patterns used, important constraints the agent should know.

## Known Issues & Constraints
Open issues, tech debt, things the agent should be aware of or avoid.

## Agent Guidelines
Specific guidance for an autonomous coding agent working in this repo:
- How to run tests to verify changes
- Files/patterns that are off-limits or require care
- How PRs / branches are structured
- Any environment variables needed

Be precise and factual. Only include what you can infer from the repo data. Do not invent details. Keep the whole document under 800 words.

After the CLAUDE.md content, on a new line write:
---SUMMARY---
A single sentence summary of the project (used for display in the mission control UI).`

// GET — return saved analysis
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ repo: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { repo } = await params
  const fullRepo = `no-limitz/${repo}`

  const rows = await db.select().from(repoAnalyses).where(eq(repoAnalyses.repo, fullRepo)).limit(1)
  if (rows.length === 0) return NextResponse.json({ analysis: null })
  return NextResponse.json({ analysis: rows[0] })
}

// POST — analyze and save
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ repo: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await currentUser()
  const { repo } = await params
  const fullRepo = `no-limitz/${repo}`
  const body = await req.json().catch(() => ({}))
  const commitToRepo: boolean = body.commitToRepo ?? true

  // Fetch repo context from GitHub
  let context
  try {
    context = await getRepoContext(repo)
  } catch (err) {
    return NextResponse.json({ error: `Failed to fetch repo data: ${err}` }, { status: 502 })
  }

  // Build prompt from context
  const treeSection = context.tree.length
    ? `\nFile tree (${context.tree.length} files, truncated):\n${context.tree.slice(0, 100).join('\n')}`
    : ''

  const filesSection = context.files.length
    ? context.files
        .map((f) => `\n### ${f.path}\n\`\`\`\n${f.content}\n\`\`\``)
        .join('\n')
    : ''

  const issuesSection = context.issues.length
    ? `\nOpen issues:\n${context.issues.map((i) => `- #${i.number}: ${i.title}`).join('\n')}`
    : ''

  const commitsSection = context.commits.length
    ? `\nRecent commits:\n${context.commits.map((c) => `- ${c.sha} ${c.message} (${c.author})`).join('\n')}`
    : ''

  const userPrompt = [
    `Repository: ${fullRepo}`,
    context.repo ? `Description: ${context.repo.description ?? 'none'}` : '',
    context.repo ? `Default branch: ${context.repo.default_branch}, Stars: ${context.repo.stargazers_count}` : '',
    `Languages: ${Object.keys(context.languages).join(', ') || 'unknown'}`,
    treeSection,
    issuesSection,
    commitsSection,
    filesSection ? `\nKey file contents:${filesSection}` : '',
  ].filter(Boolean).join('\n')

  // Stream response back to client
  const encoder = new TextEncoder()
  let fullContent = ''

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const claudeStream = client.messages.stream({
          model: 'claude-opus-4-6',
          max_tokens: 2048,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: userPrompt }],
        })

        for await (const chunk of claudeStream) {
          if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
            fullContent += chunk.delta.text
            controller.enqueue(encoder.encode(chunk.delta.text))
          }
        }

        // Parse out the CLAUDE.md content and summary
        const summaryMarker = fullContent.indexOf('---SUMMARY---')
        const claudeMd = summaryMarker > -1
          ? fullContent.slice(0, summaryMarker).trim()
          : fullContent.trim()
        const summary = summaryMarker > -1
          ? fullContent.slice(summaryMarker + 13).trim()
          : null

        // Save to DB
        await db.insert(repoAnalyses).values({
          repo: fullRepo,
          content: claudeMd,
          summary,
          analyzedBy: userId,
          analyzedAt: Date.now(),
        }).onConflictDoUpdate({
          target: repoAnalyses.repo,
          set: { content: claudeMd, summary, analyzedBy: userId, analyzedAt: Date.now() },
        })

        controller.enqueue(encoder.encode('\n\n---DONE---'))
      } catch (err) {
        controller.enqueue(encoder.encode(`\n\n---ERROR---${err}`))
      } finally {
        controller.close()
      }
    },
  })

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
    },
  })
}
