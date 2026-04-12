import { auth } from '@clerk/nextjs/server'
import { NextRequest } from 'next/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { id } = await params
  const url = `${process.env.AGENTFIELD_SERVER_URL}/api/ui/v1/executions/${id}/logs/stream`

  try {
    const upstream = await fetch(url, {
      cache: 'no-store',
      // @ts-expect-error -- Node fetch supports duplex for streaming
      duplex: 'half',
    })

    if (!upstream.ok || !upstream.body) {
      return new Response('Stream unavailable', { status: 502 })
    }

    // Pass the SSE stream straight through
    return new Response(upstream.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch {
    return new Response('Failed to connect to AgentField', { status: 502 })
  }
}
